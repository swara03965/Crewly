import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  User,
  ProviderProfile,
  Project,
  Review,
  Report,
  AuditLog,
} from './models.js';
import { auth, requireRole, wrap, HttpError } from './mw.js';
import { audit } from './audit.js';
import { recompute } from './extras.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

// Any signed-in user may report a provider profile or a review (one open report per target per reporter)
r.post(
  '/reports',
  auth,
  limiter,
  wrap(async (req, res) => {
    const d = z
      .object({
        targetType: z.enum(['provider', 'review']),
        targetId: oid,
        reason: z.enum(['spam', 'fake', 'abuse', 'other']),
        details: z.string().max(1000).default(''),
      })
      .parse(req.body);

    const Model = d.targetType === 'provider' ? ProviderProfile : Review;
    if (!(await Model.exists({ _id: d.targetId }))) {
      throw new HttpError(404, 'Target not found');
    }

    if (
      await Report.exists({
        reporter: req.user._id,
        targetType: d.targetType,
        targetId: d.targetId,
        status: 'open',
      })
    ) {
      throw new HttpError(409, 'You already reported this');
    }

    res.status(201).json({
      ok: true,
      data: await Report.create({ ...d, reporter: req.user._id }),
    });
  }),
);

const admin = [auth, requireRole('admin')];

r.get(
  '/admin/metrics',
  ...admin,
  wrap(async (_req, res) => {
    const [users, projects, openReports, reviews] = await Promise.all([
      User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
      Project.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Report.countDocuments({ status: 'open' }),
      Review.countDocuments(),
    ]);

    const map = (a) => Object.fromEntries(a.map((x) => [x._id, x.n]));
    res.json({
      ok: true,
      data: {
        users: map(users),
        projects: map(projects),
        openReports,
        reviews,
      },
    });
  }),
);

r.get(
  '/admin/reports',
  ...admin,
  wrap(async (req, res) => {
    const status = z
      .enum(['open', 'resolved', 'dismissed'])
      .default('open')
      .parse(req.query.status);

    const rs = await Report.find({ status })
      .sort('-createdAt')
      .limit(50)
      .populate('reporter', 'name')
      .lean();

    const data = await Promise.all(
      rs.map(async (x) => ({
        ...x,
        target:
          x.targetType === 'provider'
            ? await ProviderProfile.findById(x.targetId)
                .populate('user', 'name')
                .select('headline user published')
                .lean()
            : await Review.findById(x.targetId)
                .select('rating comment')
                .lean(),
      })),
    );

    res.json({ ok: true, data });
  }),
);

r.patch(
  '/admin/reports/:id',
  ...admin,
  wrap(async (req, res) => {
    const d = z
      .object({
        status: z.enum(['resolved', 'dismissed']),
        note: z.string().max(1000).default(''),
      })
      .parse(req.body);

    const rep = await Report.findOneAndUpdate(
      { _id: oid.parse(req.params.id), status: 'open' },
      { ...d, resolvedBy: req.user._id },
      { new: true },
    );
    if (!rep) {
      throw new HttpError(409, 'Report not found or already handled');
    }

    audit(req.user._id, `report.${d.status}`, 'report', rep.id, {
      note: d.note,
    });
    res.json({ ok: true, data: rep });
  }),
);

r.delete(
  '/admin/reviews/:id',
  ...admin,
  wrap(async (req, res) => {
    const v = await Review.findByIdAndDelete(oid.parse(req.params.id));
    if (!v) {
      throw new HttpError(404, 'Review not found');
    }

    await recompute(v.reviewee);
    await Report.updateMany(
      { targetType: 'review', targetId: v._id, status: 'open' },
      { status: 'resolved', resolvedBy: req.user._id, note: 'Review removed' },
    );

    audit(req.user._id, 'review.removed', 'review', v.id, {
      rating: v.rating,
    });
    res.json({ ok: true, data: { id: v.id } });
  }),
);

r.patch(
  '/admin/providers/:id/published',
  ...admin,
  wrap(async (req, res) => {
    // hide/unhide a listing profile
    const { published } = z.object({ published: z.boolean() }).parse(req.body);
    const p = await ProviderProfile.findByIdAndUpdate(
      oid.parse(req.params.id),
      { published },
      { new: true },
    );
    if (!p) {
      throw new HttpError(404, 'Profile not found');
    }

    audit(
      req.user._id,
      published ? 'provider.unhidden' : 'provider.hidden',
      'provider',
      p.id,
    );
    res.json({ ok: true, data: p });
  }),
);

r.get(
  '/admin/providers',
  ...admin,
  wrap(async (_req, res) => {
    res.json({
      ok: true,
      data: await ProviderProfile.find()
        .sort('-createdAt')
        .limit(100)
        .populate('user', 'name email status'),
    });
  }),
);

r.get(
  '/admin/audit',
  ...admin,
  wrap(async (_req, res) => {
    res.json({
      ok: true,
      data: await AuditLog.find()
        .sort('-createdAt')
        .limit(100)
        .populate('actor', 'name'),
    });
  }),
);

export default r;
