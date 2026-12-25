import { Router } from 'express';
import { z } from 'zod';
import {
  ProviderProfile,
  ServiceListing,
  CollaborationRequest,
  Proposal,
  Project,
  Review,
  Agency,
  AgencyMembership,
  AgencyClient,
} from './models.js';
import { auth, requireRole, wrap, HttpError } from './mw.js';
import { notify } from './chat.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const isPart = (doc, u) =>
  [String(doc.creator), String(doc.provider), String(doc.requester)].includes(u.id);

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
  clientId: oid.optional(),
});

async function assignedManagerClient(user, clientId) {
  if (!clientId) {
    throw new HttpError(400, 'Choose an assigned client for this request');
  }
  const membership = await AgencyMembership.findOne({
    user: user._id,
    status: 'active',
    memberRole: 'manager',
  });
  if (!membership) {
    throw new HttpError(403, 'You are not an active agency manager');
  }

  const client = await AgencyClient.findOne({
    _id: clientId,
    agency: membership.agency,
    assignedTo: user._id,
  });
  if (!client) {
    throw new HttpError(403, 'You can only request work for an assigned client');
  }
  return { membership, client };
}

r.post(
  '/requests',
  auth,
  requireRole('creator', 'manager'),
  wrap(async (req, res) => {
    const d = reqBody.parse(req.body);
    const pp = await ProviderProfile.findOne({
      _id: d.providerProfileId,
      published: true,
    });
    if (!pp) {
      throw new HttpError(404, 'Provider not found');
    }

    const { providerProfileId, clientId, ...rest } = d;
    const managerContext = req.user.role === 'manager'
      ? await assignedManagerClient(req.user, clientId)
      : null;
    const doc = await CollaborationRequest.create({
      ...rest,
      ...(req.user.role === 'creator'
        ? { creator: req.user.id, requester: req.user.id, requesterRole: 'creator' }
        : {
            requester: req.user.id,
            requesterRole: 'manager',
            agency: managerContext.membership.agency,
            client: managerContext.client._id,
          }),
      provider: pp.user,
    }); // creator always from the session

    notify(pp.user, 'request', `New request: ${doc.title}`, '/dashboard');
    res.status(201).json({ ok: true, data: doc });
  }),
);

r.get(
  '/requests',
  auth,
  requireRole('creator', 'manager', 'provider', 'agency'),
  wrap(async (req, res) => {
    let filter;
    if (req.user.role === 'agency') {
      const agency = await Agency.findOne({ owner: req.user._id }).select('_id');
      if (!agency) throw new HttpError(404, 'No agency workspace');
      filter = { agency: agency._id };
    } else {
      const ownerField = req.user.role === 'provider'
        ? 'provider'
        : req.user.role === 'creator'
          ? 'creator'
          : 'requester';
      filter = { [ownerField]: req.user.id };
    }
    const items = await CollaborationRequest.find(filter)
      .sort('-createdAt')
      .limit(50)
      .populate('creator provider requester', 'name')
      .populate('client', 'name contactEmail')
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
    if (!['pending', 'proposal_sent', 'revision_requested'].includes(rq.status)) {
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
  requireRole('creator', 'manager'),
  wrap(async (req, res) => {
    const rq = await CollaborationRequest.findOne({
      _id: oid.parse(req.params.id),
      ...(req.user.role === 'creator'
        ? { creator: req.user.id }
        : { requester: req.user.id }),
    });
    if (!rq) {
      throw new HttpError(404, 'Request not found');
    }
    if (!['pending', 'proposal_sent', 'revision_requested', 'pending_owner_approval'].includes(rq.status)) {
      throw new HttpError(409, 'Request can no longer be cancelled');
    }

    rq.status = 'cancelled';
    await rq.save();
    await Proposal.updateMany(
      {
        request: rq.id,
        status: { $in: ['submitted', 'changes_requested', 'pending_owner_approval'] },
      },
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

    if (!['pending', 'proposal_sent', 'revision_requested'].includes(rq.status)) {
      throw new HttpError(409, 'Request is closed');
    }
    if (await Proposal.exists({
      request: rq.id,
      status: { $in: ['submitted', 'pending_owner_approval'] },
    })) {
      throw new HttpError(409, 'You already have an open proposal');
    }

    const p = await Proposal.create({
      ...d,
      request: rq.id,
      requesterRole: rq.requesterRole,
      ...(rq.requesterRole === 'manager'
        ? { requester: rq.requester }
        : { creator: rq.creator, requester: rq.requester || rq.creator }),
      provider: req.user.id,
    });
    rq.status = 'proposal_sent';
    await rq.save();

    const recipient = rq.requester || rq.creator;
    notify(
      recipient,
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
    const { p, rq } = await proposalRequest(req.params.id);
    if (String(p.creator) !== req.user.id || rq.requesterRole !== 'creator') {
      throw new HttpError(403, 'Only the request creator can accept this proposal');
    }
    if (!['submitted', 'changes_requested'].includes(p.status)) {
      throw new HttpError(409, 'Proposal is not ready to accept');
    }

    const decision = await claimProposalDecision(p, rq, {
      status: 'accepted',
      requestStatuses: ['pending', 'proposal_sent', 'revision_requested', 'requested', 'proposed'],
      conflict: 'Proposal is not ready to accept',
    });
    const project = await createProjectFromProposal(decision.proposal, decision.request);
    await notifyProposalDecision(decision.proposal, decision.request, 'accepted', `Proposal accepted: ${rq.title}`);
    res.status(201).json({ ok: true, data: project });
  }),
);

r.post(
  '/proposals/:id/decline',
  auth,
  requireRole('creator', 'manager'),
  wrap(async (req, res) => {
    const { p, rq } = await proposalRequest(req.params.id);
    const owns = rq.requesterRole === 'creator'
      ? String(p.creator) === req.user.id
      : String(rq.requester) === req.user.id;
    if (!owns) throw new HttpError(403, 'You cannot reject this proposal');
    if (!['submitted', 'changes_requested', 'pending_owner_approval'].includes(p.status)) {
      throw new HttpError(409, 'Proposal is no longer open');
    }

    p.status = 'rejected';
    rq.status = 'rejected';
    await Promise.all([p.save(), rq.save()]);
    await notifyProposalDecision(p, rq, 'rejected', `Proposal rejected: ${rq.title}`);
    res.json({ ok: true, data: p });
  }),
);

r.post(
  '/proposals/:id/request-changes',
  auth,
  requireRole('creator', 'manager'),
  wrap(async (req, res) => {
    const { p, rq } = await proposalRequest(req.params.id);
    const owns = rq.requesterRole === 'creator'
      ? String(p.creator) === req.user.id
      : String(rq.requester) === req.user.id;
    if (!owns) throw new HttpError(403, 'You cannot request changes to this proposal');
    if (!['submitted', 'pending_owner_approval'].includes(p.status)) {
      throw new HttpError(409, 'Proposal is no longer open');
    }

    p.status = 'changes_requested';
    rq.status = 'revision_requested';
    await Promise.all([p.save(), rq.save()]);
    await notifyProposalDecision(p, rq, 'revision', `Changes requested for: ${rq.title}`);
    res.json({ ok: true, data: p });
  }),
);

r.post(
  '/proposals/:id/request-owner-approval',
  auth,
  requireRole('manager'),
  wrap(async (req, res) => {
    const { p, rq } = await proposalRequest(req.params.id);
    if (String(rq.requester) !== req.user.id || rq.requesterRole !== 'manager') {
      throw new HttpError(403, 'You cannot submit this proposal for approval');
    }
    if (!['submitted', 'changes_requested'].includes(p.status)) {
      throw new HttpError(409, 'Proposal is not ready for owner approval');
    }

    p.status = 'pending_owner_approval';
    rq.status = 'pending_owner_approval';
    await Promise.all([p.save(), rq.save()]);
    await notifyProposalDecision(
      p,
      rq,
      'owner_approval_requested',
      `Owner approval requested: ${rq.title}`,
    );
    res.json({ ok: true, data: p });
  }),
);

async function ownerDecision(req, res, approved) {
  const { p, rq } = await proposalRequest(req.params.id);
  if (rq.requesterRole !== 'manager' || !rq.agency) {
    throw new HttpError(409, 'This proposal does not require agency owner approval');
  }
  const agency = await Agency.findOne({ _id: rq.agency, owner: req.user._id });
  if (!agency) throw new HttpError(403, 'Only the Agency Owner can decide this proposal');
  if (p.status !== 'pending_owner_approval') {
    throw new HttpError(409, 'Proposal is not pending owner approval');
  }

  const decision = await claimProposalDecision(p, rq, {
    status: approved ? 'accepted' : 'rejected',
    requestStatuses: ['pending_owner_approval'],
    conflict: 'Proposal is not pending owner approval',
    proposalFields: { ownerApprovalBy: req.user._id, ownerApprovalAt: new Date() },
  });

  if (approved) {
    const project = await createProjectFromProposal(decision.proposal, decision.request);
    await notifyProposalDecision(decision.proposal, decision.request, 'owner_approved', `Proposal approved: ${rq.title}`);
    return res.status(201).json({ ok: true, data: project });
  }

  await notifyProposalDecision(decision.proposal, decision.request, 'owner_declined', `Proposal declined by the Agency Owner: ${rq.title}`);
  return res.json({ ok: true, data: decision.proposal });
}

r.post(
  '/proposals/:id/owner-approve',
  auth,
  requireRole('agency'),
  wrap((req, res) => ownerDecision(req, res, true)),
);

r.post(
  '/proposals/:id/owner-decline',
  auth,
  requireRole('agency'),
  wrap((req, res) => ownerDecision(req, res, false)),
);

// Claim the request, not just the proposal: concurrent submissions may already
// have left multiple proposals for a single request. The conditional update is
// atomic on standalone MongoDB and only its winner may create a project.
async function claimProposalDecision(p, rq, { status, requestStatuses, conflict, proposalFields = {} }) {
  if (!requestStatuses.includes(rq.status)) {
    throw new HttpError(409, conflict);
  }

  const request = await CollaborationRequest.findOneAndUpdate(
    { _id: rq._id, status: rq.status },
    { $set: { status } },
    { new: true, runValidators: true },
  );
  if (!request) throw new HttpError(409, conflict);

  const proposal = await Proposal.findOneAndUpdate(
    { _id: p._id, status: p.status },
    { $set: { status, ...proposalFields } },
    { new: true, runValidators: true },
  );
  if (!proposal) {
    // The proposal changed before our write; release our claim, but only if
    // the request still has the state and timestamp we wrote.
    await CollaborationRequest.updateOne(
      { _id: request._id, status, updatedAt: request.updatedAt },
      { $set: { status: rq.status } },
    );
    throw new HttpError(409, conflict);
  }

  return { proposal, request };
}

async function createProjectFromProposal(p, rq) {
  return Project.create({
    creator: p.creator,
    provider: p.provider,
    requester: rq.requester,
    requesterRole: rq.requesterRole,
    agency: rq.agency,
    client: rq.client,
    request: p.request,
    proposal: p.id,
    title: rq.title,
    budget: p.price,
    status: 'active',
  });
}

async function proposalRequest(id) {
  const p = await Proposal.findById(oid.parse(id));
  if (!p) throw new HttpError(404, 'Proposal not found');
  const rq = await CollaborationRequest.findById(p.request);
  if (!rq) throw new HttpError(404, 'Request not found');
  return { p, rq };
}

async function notifyProposalDecision(p, rq, type, message) {
  notify(p.provider, type, message, '/dashboard');
  if (rq.requester) notify(rq.requester, type, message, '/dashboard');
  if (rq.agency) {
    const agency = await Agency.findById(rq.agency).select('owner');
    if (agency?.owner) notify(agency.owner, type, message, '/agency/dashboard');
  }
}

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
  requireRole('creator', 'manager', 'provider'),
  wrap(async (req, res) => {
    const ownerField = req.user.role === 'manager' ? 'requester' : req.user.role;
    const items = await Project.find({ [ownerField]: req.user.id })
      .sort('-updatedAt')
      .limit(50)
      .populate('creator provider requester', 'name')
      .populate('client', 'name contactEmail')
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
const ACTIVE = ['active', 'accepted', 'in_progress'];
const open = (p) => [...ACTIVE, 'in_review'].includes(p.status);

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

// provider submits for review; creator/manager approves (completes) or requests a revision
const FLOW = {
  provider: {
    active: ['in_review'],
    accepted: ['in_review'],
    in_progress: ['in_review'],
  },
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

    const isClient = [String(p.creator), String(p.requester)].includes(req.user.id);
    const who = isClient ? 'creator' : 'provider';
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
