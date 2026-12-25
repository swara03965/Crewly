import { Router } from 'express';
import { z } from 'zod';
import {
  ProviderProfile,
  Project,
  ContentItem,
  Review,
  CONTENT_STATUSES,
} from './models.js';
import { auth, wrap, HttpError } from './mw.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

// ---- Content calendar ----
async function visible(user) {
  // owner, assignee, or participant of the linked project
  const ids = (
    await Project.find({
      $or: [{ creator: user.id }, { provider: user.id }, { requester: user.id }],
    }).select('_id')
  ).map((p) => p._id);

  return {
    $or: [
      { owner: user._id },
      { assignee: user._id },
      { project: { $in: ids } },
    ],
  };
}

const item = z.object({
  title: z.string().trim().min(1).max(140),
  contentType: z.string().max(40).default('video'),
  platform: z.string().max(40).default(''),
  caption: z.string().max(2200).default(''),
  notes: z.string().max(2000).default(''),
  assetRefs: z.array(z.string().max(300)).max(20).default([]),
  dueDate: z.coerce.date(),
  status: z.enum(CONTENT_STATUSES).default('Idea'),
  project: oid.optional(),
  assignee: oid.optional(),
});

async function checkLinks(d, user) {
  if (d.assignee && !d.project) {
    throw new HttpError(400, 'An assignee requires a project');
  }

  if (d.project) {
    const p = await Project.findById(d.project);
    const parts = p ? [String(p.creator), String(p.provider), String(p.requester)] : [];
    if (!p || !parts.includes(user.id)) {
      throw new HttpError(404, 'Project not found');
    }
    if (d.assignee && !parts.includes(d.assignee)) {
      throw new HttpError(400, 'Assignee must be a project participant');
    }
  }
}

r.get(
  '/content',
  auth,
  wrap(async (req, res) => {
    const q = z
      .object({
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
        status: z.enum(CONTENT_STATUSES).optional(),
      })
      .parse(req.query);

    const f = { ...(await visible(req.user)) };
    const and = [];
    if (q.from || q.to) {
      and.push({
        dueDate: {
          ...(q.from && { $gte: q.from }),
          ...(q.to && { $lt: q.to }),
        },
      });
    }
    if (q.status) {
      and.push({ status: q.status });
    }
    if (and.length) {
      f.$and = and;
    }

    res.json({
      ok: true,
      data: await ContentItem.find(f).sort('dueDate').limit(500),
    });
  }),
);

r.post(
  '/content',
  auth,
  wrap(async (req, res) => {
    const d = item.parse(req.body);
    await checkLinks(d, req.user);
    res.status(201).json({
      ok: true,
      data: await ContentItem.create({ ...d, owner: req.user._id }),
    });
  }),
);

async function find(req) {
  const c = await ContentItem.findOne({
    _id: oid.parse(req.params.id),
    ...(await visible(req.user)),
  });
  if (!c) {
    throw new HttpError(404, 'Item not found');
  }
  return c;
}

r.patch(
  '/content/:id',
  auth,
  wrap(async (req, res) => {
    const c = await find(req);
    const d = item.partial().strict().parse(req.body);

    await checkLinks(
      {
        project: c.project?.toString(),
        assignee: c.assignee?.toString(),
        ...d,
      },
      req.user,
    );

    c.set(d);
    await c.save();
    res.json({ ok: true, data: c });
  }),
);

r.delete(
  '/content/:id',
  auth,
  wrap(async (req, res) => {
    // only the owner may delete
    const c = await find(req);
    if (String(c.owner) !== req.user.id) {
      throw new HttpError(403, 'Only the owner can delete this item');
    }

    await c.deleteOne();
    res.json({ ok: true, data: { id: c.id } });
  }),
);

// ---- Reviews ----
export async function recompute(userId) {
  const [a] = await Review.aggregate([
    { $match: { reviewee: userId } },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  await ProviderProfile.updateOne(
    { user: userId },
    {
      ratingAvg: a ? Math.round(a.avg * 10) / 10 : 0,
      ratingCount: a ? a.n : 0,
    },
  );
}

const rev = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).default(''),
});

r.post(
  '/projects/:id/reviews',
  auth,
  wrap(async (req, res) => {
    const p = await Project.findById(oid.parse(req.params.id));
    if (!p || ![String(p.creator), String(p.provider), String(p.requester)].includes(req.user.id)) {
      throw new HttpError(404, 'Project not found');
    }
    if (p.status !== 'completed') {
      throw new HttpError(409, 'Reviews open once the project is completed');
    }

    const reviewee =
      String(p.provider) === req.user.id ? p.creator || p.requester : p.provider; // derived server-side
    const review = await Review.create({
      ...rev.parse(req.body),
      project: p._id,
      reviewer: req.user._id,
      reviewee,
    }); // unique index blocks duplicates (409)

    await recompute(reviewee);
    res.status(201).json({ ok: true, data: review });
  }),
);

r.patch(
  '/reviews/:id',
  auth,
  wrap(async (req, res) => {
    const v = await Review.findOne({
      _id: oid.parse(req.params.id),
      reviewer: req.user._id,
    });
    if (!v) {
      throw new HttpError(404, 'Review not found');
    }

    v.set(rev.partial().strict().parse(req.body));
    await v.save();
    await recompute(v.reviewee);

    res.json({ ok: true, data: v });
  }),
);

r.get(
  '/providers/:id/reviews',
  wrap(async (req, res) => {
    const pp = await ProviderProfile.findOne({
      _id: oid.parse(req.params.id),
      published: true,
    });
    if (!pp) {
      throw new HttpError(404, 'Profile not found');
    }

    res.json({
      ok: true,
      data: await Review.find({ reviewee: pp.user })
        .sort('-createdAt')
        .limit(50)
        .populate('reviewer', 'name')
        .select('rating comment reviewer createdAt'),
    });
  }),
);

export default r;
