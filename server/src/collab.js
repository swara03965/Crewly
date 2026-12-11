import { Router } from 'express';
import { z } from 'zod';
import {
  ProviderProfile,
  ServiceListing,
  CollaborationRequest,
  Proposal,
  Project,
  Review,
} from './models.js';
import { auth, requireRole, wrap, HttpError } from './mw.js';
import { notify } from './chat.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const isPart = (doc, u) => [String(doc.creator), String(doc.provider)].includes(u.id);

// ---- Service listings (provider-owned) ----
const listing = z.object({
  title: z.string().trim().min(3).max(120),
  category: z.string().trim().min(2).max(40),
  description: z.string().max(2000).default(''),
  deliverables: z.array(z.string().trim().max(120)).max(10).default([]),
  price: z.number().min(0),
  deliveryDays: z.number().int().min(1).max(365).default(7),
  active: z.boolean().default(true),
});

r.get(
  '/listings',
  wrap(async (req, res) => {
    const f = { active: true };
    if (req.query.provider) {
      f.provider = oid.parse(req.query.provider);
    }

    res.json({
      ok: true,
      data: await ServiceListing.find(f).sort('-createdAt').limit(50),
    });
  }),
);

r.get(
  '/listings/mine',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    res.json({
      ok: true,
      data: await ServiceListing.find({ provider: req.user.id }).sort(
        '-createdAt',
      ),
    });
  }),
);

r.post(
  '/listings',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    res.status(201).json({
      ok: true,
      data: await ServiceListing.create({
        ...listing.parse(req.body),
        provider: req.user.id,
      }),
    });
  }),
);

r.patch(
  '/listings/:id',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const l = await ServiceListing.findOneAndUpdate(
      { _id: oid.parse(req.params.id), provider: req.user.id },
      { $set: listing.partial().strict().parse(req.body) },
      { new: true, runValidators: true },
    );
    if (!l) {
      throw new HttpError(404, 'Listing not found');
    }

    res.json({ ok: true, data: l });
  }),
);

r.delete(
  '/listings/:id',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const l = await ServiceListing.findOneAndDelete({
      _id: oid.parse(req.params.id),
      provider: req.user.id,
    });
    if (!l) {
      throw new HttpError(404, 'Listing not found');
    }

    res.json({ ok: true, data: { id: l.id } });
  }),
);

// ---- Requests ----
const reqBody = z.object({
  providerProfileId: oid,
  title: z.string().trim().min(3).max(120),
  brief: z.string().trim().min(10).max(4000),
  budget: z.number().min(0).default(0),
  deadline: z.coerce.date().optional(),
});

r.post(
  '/requests',
  auth,
  requireRole('creator'),
  wrap(async (req, res) => {
    const d = reqBody.parse(req.body);
    const pp = await ProviderProfile.findOne({
      _id: d.providerProfileId,
      published: true,
    });
    if (!pp) {
      throw new HttpError(404, 'Provider not found');
    }

    const { providerProfileId, ...rest } = d;
    const doc = await CollaborationRequest.create({
      ...rest,
      creator: req.user.id,
      provider: pp.user,
    }); // creator always from the session

    notify(pp.user, 'request', `New request: ${doc.title}`, '/dashboard');
    res.status(201).json({ ok: true, data: doc });
  }),
);

r.get(
  '/requests',
  auth,
  requireRole('creator', 'provider'),
  wrap(async (req, res) => {
    const items = await CollaborationRequest.find({
      [req.user.role]: req.user.id,
    })
      .sort('-createdAt')
      .limit(50)
      .populate('creator provider', 'name')
      .lean();

    const props = await Proposal.find({
      request: { $in: items.map((i) => i._id) },
    }).lean();

    res.json({
      ok: true,
      data: items.map((i) => ({
        ...i,
        proposals: props.filter((p) => String(p.request) === String(i._id)),
      })),
    });
  }),
);

async function ownedRequest(id, user, field) {
  const rq = await CollaborationRequest.findOne({
    _id: oid.parse(id),
    [field]: user.id,
  });
  if (!rq) {
    throw new HttpError(404, 'Request not found');
  }
  return rq;
}

r.post(
  '/requests/:id/decline',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const rq = await ownedRequest(req.params.id, req.user, 'provider');
    if (!['pending', 'proposal_sent'].includes(rq.status)) {
      throw new HttpError(409, 'Request can no longer be declined');
    }

    rq.status = 'declined';
    await rq.save();
    res.json({ ok: true, data: rq });
  }),
);

r.post(
  '/requests/:id/cancel',
  auth,
  requireRole('creator'),
  wrap(async (req, res) => {
    const rq = await ownedRequest(req.params.id, req.user, 'creator');
    if (!['pending', 'proposal_sent'].includes(rq.status)) {
      throw new HttpError(409, 'Request can no longer be cancelled');
    }

    rq.status = 'cancelled';
    await rq.save();
    await Proposal.updateMany(
      { request: rq.id, status: 'submitted' },
      { status: 'declined' },
    );

    res.json({ ok: true, data: rq });
  }),
);

// ---- Proposals ----
const prop = z.object({
  price: z.number().min(0),
  deliveryDays: z.number().int().min(1).max(365).default(7),
  message: z.string().max(3000).default(''),
});

r.post(
  '/requests/:id/proposals',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const rq = await ownedRequest(req.params.id, req.user, 'provider');
    const d = prop.parse(req.body);

    if (!['pending', 'proposal_sent'].includes(rq.status)) {
      throw new HttpError(409, 'Request is closed');
    }
    if (await Proposal.exists({ request: rq.id, status: 'submitted' })) {
      throw new HttpError(409, 'You already have an open proposal');
    }

    const p = await Proposal.create({
      ...d,
      request: rq.id,
      creator: rq.creator,
      provider: req.user.id,
    });
    rq.status = 'proposal_sent';
    await rq.save();

    notify(
      rq.creator,
      'proposal',
      `New proposal for ${rq.title}`,
      '/dashboard',
    );
    res.status(201).json({ ok: true, data: p });
  }),
);

r.post(
  '/proposals/:id/accept',
  auth,
  requireRole('creator'),
  wrap(async (req, res) => {
    // atomic transition prevents double-accept; price comes from the stored proposal, never the client
    const p = await Proposal.findOneAndUpdate(
      { _id: oid.parse(req.params.id), creator: req.user.id, status: 'submitted' },
      { status: 'accepted' },
      { new: true },
    );
    if (!p) {
      throw new HttpError(409, 'Proposal not available');
    }

    const rq = await CollaborationRequest.findByIdAndUpdate(
      p.request,
      { status: 'accepted' },
      { new: true },
    );
    const project = await Project.create({
      creator: p.creator,
      provider: p.provider,
      request: p.request,
      proposal: p.id,
      title: rq.title,
      budget: p.price,
    });

    notify(
      p.provider,
      'accepted',
      `Proposal accepted: ${rq.title}`,
      '/dashboard',
    );
    res.status(201).json({ ok: true, data: project });
  }),
);

r.post(
  '/proposals/:id/decline',
  auth,
  requireRole('creator'),
  wrap(async (req, res) => {
    const p = await Proposal.findOneAndUpdate(
      { _id: oid.parse(req.params.id), creator: req.user.id, status: 'submitted' },
      { status: 'declined' },
      { new: true },
    );
    if (!p) {
      throw new HttpError(409, 'Proposal not available');
    }

    await CollaborationRequest.updateOne(
      { _id: p.request, status: 'proposal_sent' },
      { status: 'pending' },
    );
    res.json({ ok: true, data: p });
  }),
);

// ---- Projects & tasks (participants only; non-participants get 404 so existence isn't leaked) ----
async function project(req) {
  const p = await Project.findById(oid.parse(req.params.id));
  if (!p || !isPart(p, req.user)) {
    throw new HttpError(404, 'Project not found');
  }
  return p;
}

r.get(
  '/projects',
  auth,
  requireRole('creator', 'provider'),
  wrap(async (req, res) => {
    const items = await Project.find({ [req.user.role]: req.user.id })
      .sort('-updatedAt')
      .limit(50)
      .populate('creator provider', 'name')
      .lean();

    const revs = await Review.find({
      project: { $in: items.map((i) => i._id) },
      reviewer: req.user._id,
    }).lean();
    const revByProj = new Map(revs.map((v) => [String(v.project), v]));

    res.json({
      ok: true,
      data: items.map((i) => ({
        ...i,
        myReview: revByProj.get(String(i._id)) || null,
      })),
    });
  }),
);

r.get(
  '/projects/:id',
  auth,
  wrap(async (req, res) => {
    res.json({ ok: true, data: await project(req) });
  }),
);

const taskBody = z.object({
  title: z.string().trim().min(1).max(140),
  assignee: oid.optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  dueDate: z.coerce.date().optional(),
});
const open = (p) => ['active', 'in_review'].includes(p.status);

r.post(
  '/projects/:id/tasks',
  auth,
  wrap(async (req, res) => {
    const p = await project(req);
    const d = taskBody.parse(req.body);

    if (!open(p)) {
      throw new HttpError(409, 'Project is closed');
    }
    if (d.assignee && !isPart(p, { id: d.assignee })) {
      throw new HttpError(400, 'Assignee must be a project participant');
    }

    p.tasks.push(d);
    await p.save();
    res.status(201).json({ ok: true, data: p });
  }),
);

r.patch(
  '/projects/:id/tasks/:taskId',
  auth,
  wrap(async (req, res) => {
    const p = await project(req);
    const t = p.tasks.id(oid.parse(req.params.taskId));
    if (!t || !open(p)) {
      throw new HttpError(404, 'Task not found');
    }

    const d = taskBody
      .partial()
      .extend({ status: z.enum(['todo', 'doing', 'done']).optional() })
      .strict()
      .parse(req.body);

    if (d.assignee && !isPart(p, { id: d.assignee })) {
      throw new HttpError(400, 'Assignee must be a project participant');
    }

    t.set(d);
    await p.save();
    res.json({ ok: true, data: p });
  }),
);

// provider submits for review; creator approves (completes) or requests a revision
const FLOW = {
  provider: { active: ['in_review'] },
  creator: { in_review: ['completed', 'active'] },
};

r.patch(
  '/projects/:id/status',
  auth,
  wrap(async (req, res) => {
    const p = await project(req);
    const { status } = z
      .object({
        status: z.enum(['in_review', 'completed', 'active']),
      })
      .parse(req.body);

    const who = String(p.creator) === req.user.id ? 'creator' : 'provider';
    if (!FLOW[who][p.status]?.includes(status)) {
      throw new HttpError(
        403,
        'That status change is not allowed for you right now',
      );
    }

    p.status = status;
    await p.save();
    res.json({ ok: true, data: p });
  }),
);

export default r;
