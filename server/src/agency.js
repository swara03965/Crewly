import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import {
  User,
  Agency,
  AgencyMembership,
  AgencyClient,
  AgencyDeliverable,
  AgencyInvitation,
} from './models.js';
import { auth, requireRole, protectDemo, wrap, HttpError } from './mw.js';
import { notify } from './chat.js';

// Access model (deliberately small): the agency OWNER (role "agency") has full control; ACTIVE MEMBERS (provider accounts that accepted an invite)
// can only see clients assigned to them and deliverables assigned to them, and can update the status of their own deliverables.
const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const hashToken = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function ctx(user) {
  const own = await Agency.findOne({ owner: user._id });
  if (own) {
    return { agency: own, owner: true };
  }
  const m = await AgencyMembership.findOne({
    user: user._id,
    status: 'active',
  }).populate('agency');
  return m?.agency ? { agency: m.agency, owner: false } : null;
}

async function any(req) {
  const c = await ctx(req.user);
  if (!c) {
    throw new HttpError(404, 'No agency workspace');
  }
  return c;
}

async function owned(req) {
  const c = await any(req);
  if (!c.owner) {
    throw new HttpError(403, 'Only the agency owner can do this');
  }
  return c.agency;
}

const isMember = (agency, id) =>
  AgencyMembership.exists({ agency: agency._id, user: id, status: 'active' });

r.get(
  '/agency/mine',
  auth,
  wrap(async (req, res) => {
    const c = await ctx(req.user);
    if (!c) {
      return res.json({ ok: true, data: null });
    }

    const [members, clients] = await Promise.all([
      AgencyMembership.countDocuments({
        agency: c.agency._id,
        status: 'active',
      }),
      AgencyClient.countDocuments(
        c.owner
          ? { agency: c.agency._id }
          : { agency: c.agency._id, assignedTo: req.user._id },
      ),
    ]);

    res.json({
      ok: true,
      data: { agency: c.agency, owner: c.owner, members, clients },
    });
  }),
);

r.post(
  '/agency',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const d = z
      .object({
        name: z.string().trim().min(2).max(100),
        description: z.string().max(1000).default(''),
      })
      .parse(req.body);

    if (await Agency.exists({ owner: req.user._id })) {
      throw new HttpError(409, 'You already have an agency workspace');
    }

    res.status(201).json({
      ok: true,
      data: await Agency.create({ ...d, owner: req.user._id }),
    });
  }),
);

r.patch(
  '/agency',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    a.set(
      z
        .object({
          name: z.string().trim().min(2).max(100),
          description: z.string().max(1000),
        })
        .partial()
        .strict()
        .parse(req.body),
    );
    await a.save();
    res.json({ ok: true, data: a });
  }),
);

r.get(
  '/agency/overview',
  auth,
  requireRole('agency'),
  wrap(async (req, res) => {
    const a = await owned(req);
    const f = { agency: a._id };
    const [clients, members, byStatus, overdue] = await Promise.all([
      AgencyClient.countDocuments(f),
      AgencyMembership.countDocuments({ ...f, status: 'active' }),
      AgencyDeliverable.aggregate([
        { $match: f },
        { $group: { _id: '$status', n: { $sum: 1 } } },
      ]),
      AgencyDeliverable.countDocuments({
        ...f,
        status: { $ne: 'done' },
        dueDate: { $lt: new Date() },
      }),
    ]);

    res.json({
      ok: true,
      data: {
        clients,
        members,
        overdue,
        deliverables: Object.fromEntries(byStatus.map((x) => [x._id, x.n])),
      },
    });
  }),
);

r.get(
  '/manager/overview',
  auth,
  requireRole('manager'),
  wrap(async (req, res) => {
    const membership = await AgencyMembership.findOne({
      user: req.user._id,
      status: 'active',
    }).populate('agency', 'name description');
    if (!membership) {
      return res.json({ ok: true, data: null });
    }

    const agencyId = membership.agency._id;
    const [clients, deliverables] = await Promise.all([
      AgencyClient.find({ agency: agencyId, assignedTo: req.user._id })
        .sort('name').limit(100),
      AgencyDeliverable.find({ agency: agencyId, assignee: req.user._id })
        .sort('dueDate').limit(100).populate('client', 'name'),
    ]);
    res.json({
      ok: true,
      data: { agency: membership.agency, clients, deliverables },
    });
  }),
);

// ---- Team ----
r.get(
  '/agency/team',
  auth,
  requireRole('agency'),
  wrap(async (req, res) => {
    const a = await owned(req);
    res.json({
      ok: true,
      data: await AgencyMembership.find({ agency: a._id }).populate(
        'user',
        'name email',
      ),
    });
  }),
);

r.post(
  '/agency/team/invite',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const { email, role } = z
      .object({
        email: z.string().trim().email().toLowerCase(),
        role: z.enum(['creator', 'manager', 'provider']).default('manager'),
      })
      .parse(req.body);

    const existing = await User.findOne({ email, status: 'active' });
    if (existing && (await AgencyMembership.exists({ agency: a._id, user: existing._id }))) {
      throw new HttpError(409, 'Already invited or a member');
    }

    await AgencyInvitation.deleteMany({ agency: a._id, email, acceptedAt: null });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const invitation = await AgencyInvitation.create({
      agency: a._id,
      email,
      role,
      tokenHash: hashToken(rawToken),
      invitedBy: req.user._id,
      expiresAt: new Date(Date.now() + 7 * 864e5),
    });

    if (existing) {
      await AgencyMembership.create({
        agency: a._id,
        user: existing._id,
        status: 'invited',
        memberRole: role,
      });
      notify(
        existing._id,
        'invite',
        `${a.name} invited you to join their agency`,
        existing.role === 'provider' ? '/provider/agency' : `/accept-invite?token=${rawToken}`,
      );
    }

    res.status(201).json({
      ok: true,
      data: {
        id: invitation.id,
        email,
        role,
        expiresAt: invitation.expiresAt,
        // Replace this with an email provider in production; no secret is persisted in the URL.
        inviteUrl: `${process.env.CLIENT_ORIGIN || ''}/accept-invite?token=${rawToken}`,
      },
    });
  }),
);

r.delete(
  '/agency/team/:id',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const m = await AgencyMembership.findOneAndDelete({
      _id: oid.parse(req.params.id),
      agency: a._id,
    });
    if (!m) {
      throw new HttpError(404, 'Member not found');
    }

    await AgencyClient.updateMany(
      { agency: a._id },
      { $pull: { assignedTo: m.user } },
    );
    await AgencyDeliverable.updateMany(
      { agency: a._id, assignee: m.user },
      { $unset: { assignee: 1 } },
    );
    res.json({ ok: true, data: { id: m.id } });
  }),
);

r.get(
  '/invitations',
  auth,
  wrap(async (req, res) => {
    const [memberships, allUserMemberships, secure] = await Promise.all([
      AgencyMembership.find({ user: req.user._id, status: 'invited' }).populate('agency', 'name description'),
      AgencyMembership.find({ user: req.user._id }).select('agency').lean(),
      AgencyInvitation.find({ email: req.user.email, acceptedAt: null, expiresAt: { $gt: new Date() } }).populate('agency', 'name description'),
    ]);
    const memberAgencyIds = new Set(allUserMemberships.map((m) => String(m.agency)));
    const extraInvites = secure
      .filter((x) => x.agency && !memberAgencyIds.has(String(x.agency._id)))
      .map((x) => ({ ...x.toObject(), secure: true }));
    res.json({
      ok: true,
      data: [...memberships, ...extraInvites],
    });
  }),
);

r.post(
  '/invitations/accept',
  auth,
  wrap(async (req, res) => {
    const { token } = z.object({ token: z.string().min(40).max(100) }).parse(req.body);
    const invitation = await AgencyInvitation.findOne({
      tokenHash: hashToken(token),
      email: req.user.email,
      acceptedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!invitation) throw new HttpError(404, 'Invitation is invalid, expired, or belongs to another email');

    const membership = await AgencyMembership.findOneAndUpdate(
      { agency: invitation.agency, user: req.user._id },
      { $set: { status: 'active', memberRole: invitation.role } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    invitation.acceptedAt = new Date();
    await invitation.save();
    res.json({ ok: true, data: membership });
  }),
);

r.post(
  '/invitations/:id/:action(accept|decline)',
  auth,
  requireRole('creator', 'manager', 'provider'),
  wrap(async (req, res) => {
    const id = oid.parse(req.params.id);
    const q = {
      _id: id,
      user: req.user._id,
      status: 'invited',
    };
    let m =
      req.params.action === 'accept'
        ? await AgencyMembership.findOneAndUpdate(
            q,
            { status: 'active' },
            { new: true },
          )
        : await AgencyMembership.findOneAndDelete(q);

    if (!m) {
      const inv = await AgencyInvitation.findOne({
        _id: id,
        email: req.user.email,
        acceptedAt: null,
        expiresAt: { $gt: new Date() },
      });
      if (!inv) {
        throw new HttpError(404, 'Invitation not found');
      }
      if (req.params.action === 'accept') {
        m = await AgencyMembership.findOneAndUpdate(
          { agency: inv.agency, user: req.user._id },
          { $set: { status: 'active', memberRole: inv.role } },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        );
        inv.acceptedAt = new Date();
        await inv.save();
      } else {
        await inv.deleteOne();
        return res.json({ ok: true, data: { id: inv.id } });
      }
    } else if (req.params.action === 'accept') {
      await AgencyInvitation.updateMany(
        { agency: m.agency, email: req.user.email, acceptedAt: null },
        { acceptedAt: new Date() },
      );
    } else {
      await AgencyInvitation.deleteMany({ agency: m.agency, email: req.user.email, acceptedAt: null });
    }

    res.json({ ok: true, data: m });
  }),
);

// ---- Clients ----
const client = z.object({
  name: z.string().trim().min(2).max(100),
  contactEmail: z.string().email().max(200).or(z.literal('')).default(''),
  notes: z.string().max(2000).default(''),
  assignedTo: z.array(oid).max(50).default([]),
});

async function checkAssignees(a, ids) {
  for (const id of ids) {
    if (!(await isMember(a, id))) {
      throw new HttpError(400, 'Assignees must be active team members');
    }
  }
}

r.get(
  '/agency/clients',
  auth,
  wrap(async (req, res) => {
    const c = await any(req);
    const f = { agency: c.agency._id };
    if (!c.owner) {
      f.assignedTo = req.user._id;
    }

    res.json({
      ok: true,
      data: await AgencyClient.find(f).sort('name').limit(200),
    });
  }),
);

r.post(
  '/agency/clients',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const d = client.parse(req.body);
    await checkAssignees(a, d.assignedTo);
    res.status(201).json({
      ok: true,
      data: await AgencyClient.create({ ...d, agency: a._id }),
    });
  }),
);

r.patch(
  '/agency/clients/:id',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const c = await AgencyClient.findOne({
      _id: oid.parse(req.params.id),
      agency: a._id,
    });
    if (!c) {
      throw new HttpError(404, 'Client not found');
    }

    const d = client.partial().strict().parse(req.body);
    if (d.assignedTo) {
      await checkAssignees(a, d.assignedTo);
    }

    c.set(d);
    await c.save();
    res.json({ ok: true, data: c });
  }),
);

r.delete(
  '/agency/clients/:id',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const c = await AgencyClient.findOneAndDelete({
      _id: oid.parse(req.params.id),
      agency: a._id,
    });
    if (!c) {
      throw new HttpError(404, 'Client not found');
    }

    await AgencyDeliverable.deleteMany({ client: c._id });
    res.json({ ok: true, data: { id: c.id } });
  }),
);

// ---- Deliverables ----
const del = z.object({
  client: oid,
  title: z.string().trim().min(1).max(140),
  assignee: oid.optional(),
  dueDate: z.coerce.date().optional(),
  status: z.enum(['todo', 'doing', 'done']).default('todo'),
});

r.get(
  '/agency/deliverables',
  auth,
  wrap(async (req, res) => {
    const c = await any(req);
    const f = { agency: c.agency._id };
    if (!c.owner) {
      f.assignee = req.user._id;
    }

    res.json({
      ok: true,
      data: await AgencyDeliverable.find(f)
        .sort('dueDate')
        .limit(300)
        .populate('client', 'name')
        .populate('assignee', 'name'),
    });
  }),
);

r.post(
  '/agency/deliverables',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const d = del.parse(req.body);

    if (!(await AgencyClient.exists({ _id: d.client, agency: a._id }))) {
      throw new HttpError(404, 'Client not found');
    }
    if (d.assignee) {
      await checkAssignees(a, [d.assignee]);
    }

    res.status(201).json({
      ok: true,
      data: await AgencyDeliverable.create({ ...d, agency: a._id }),
    });
  }),
);

r.patch(
  '/agency/deliverables/:id',
  auth,
  protectDemo,
  wrap(async (req, res) => {
    const c = await any(req);
    const x = await AgencyDeliverable.findOne({
      _id: oid.parse(req.params.id),
      agency: c.agency._id,
    });
    if (!x) {
      throw new HttpError(404, 'Deliverable not found');
    }

    if (c.owner) {
      const d = del.partial().strict().parse(req.body);
      if (d.assignee) {
        await checkAssignees(c.agency, [d.assignee]);
      }
      x.set(d);
    } else {
      if (String(x.assignee) !== req.user.id) {
        throw new HttpError(404, 'Deliverable not found');
      }
      x.status = z
        .object({ status: z.enum(['todo', 'doing', 'done']) })
        .strict()
        .parse(req.body).status; // members: status only
    }

    await x.save();
    res.json({ ok: true, data: x });
  }),
);

r.delete(
  '/agency/deliverables/:id',
  auth,
  requireRole('agency'),
  protectDemo,
  wrap(async (req, res) => {
    const a = await owned(req);
    const x = await AgencyDeliverable.findOneAndDelete({
      _id: oid.parse(req.params.id),
      agency: a._id,
    });
    if (!x) {
      throw new HttpError(404, 'Deliverable not found');
    }

    res.json({ ok: true, data: { id: x.id } });
  }),
);

export default r;
