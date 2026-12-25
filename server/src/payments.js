import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { Project, PaymentRecord } from './models.js';
import { auth, requireRole, wrap, HttpError } from './mw.js';
import { notify } from './chat.js';

// DEMO MODE ONLY: records and statuses, no gateway, no card data, no real transfer.
const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

r.get(
  '/payments',
  auth,
  requireRole('creator', 'manager', 'provider'),
  wrap(async (req, res) => {
    const filter =
      req.user.role === 'provider'
        ? { provider: req.user.id }
        : { $or: [{ creator: req.user.id }, { requester: req.user.id }] };
    const items = await PaymentRecord.find(filter)
      .sort('-createdAt')
      .limit(200)
      .lean();
    const sum = (s) =>
      items.filter((i) => i.status === s).reduce((t, i) => t + i.amount, 0);

    res.json({
      ok: true,
      data: {
        items,
        summary: {
          invoiced: sum('invoiced'),
          paidDemo: sum('paid_demo'),
          currency: 'INR',
          demo: true,
        },
      },
    });
  }),
);

r.post(
  '/projects/:id/invoice',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const p = await Project.findOne({
      _id: oid.parse(req.params.id),
      provider: req.user.id,
    });
    if (!p) {
      throw new HttpError(404, 'Project not found');
    }
    if (p.status === 'cancelled') {
      throw new HttpError(409, 'Project is cancelled');
    }
    if (await PaymentRecord.exists({ project: p._id })) {
      throw new HttpError(409, 'This project already has an invoice');
    }

    const clientUser = p.creator || p.requester;
    const rec = await PaymentRecord.create({
      project: p._id,
      creator: clientUser,
      requester: p.requester,
      provider: p.provider,
      amount: p.budget,
      invoiceNumber: `INV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    });

    if (clientUser) {
      notify(
        clientUser,
        'invoice',
        `Invoice ${rec.invoiceNumber} for ${p.title}`,
        '/dashboard',
      );
    }
    res.status(201).json({ ok: true, data: rec });
  }),
);

r.post(
  '/payments/:id/pay-demo',
  auth,
  requireRole('creator', 'manager'),
  wrap(async (req, res) => {
    if (process.env.PAYMENTS_DEMO !== 'true') {
      throw new HttpError(
        501,
        'No payment gateway is configured and demo payments are disabled',
      );
    }

    const rec = await PaymentRecord.findOneAndUpdate(
      {
        _id: oid.parse(req.params.id),
        $or: [{ creator: req.user.id }, { requester: req.user.id }],
        status: 'invoiced',
      },
      { status: 'paid_demo', paidAt: new Date() },
      { new: true },
    );
    if (!rec) {
      throw new HttpError(409, 'Invoice not available');
    }

    notify(
      rec.provider,
      'invoice',
      `Invoice ${rec.invoiceNumber} marked paid (demo, no money moved)`,
      '/dashboard',
    );
    res.json({ ok: true, data: rec });
  }),
);

export default r;
