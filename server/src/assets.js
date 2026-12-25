import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import express, { Router } from 'express';
import { z } from 'zod';
import { Project, Asset } from './models.js';
import { auth, wrap, HttpError } from './mw.js';
import { notify } from './chat.js';

// Local-disk storage adapter for development. For production swap writeFile/sendFile for S3/GCS (see README).
const DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
const MAX = (Number(process.env.MAX_UPLOAD_MB) || 25) * 1024 * 1024;
const TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};
const SIG = {
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
};

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const part = (p, u) =>
  [String(p.creator), String(p.provider), String(p.requester)].includes(u.id);
const isClientUser = (p, u) =>
  [String(p.creator), String(p.requester)].includes(u.id);

async function proj(req) {
  const p = await Project.findById(oid.parse(req.params.id));
  if (!p || !part(p, req.user)) {
    throw new HttpError(404, 'Project not found');
  }
  return p;
}

const cleanName = (n) =>
  String(n || 'file')
    .split(/[\\/]/)
    .pop()
    .replace(/[^\w .()-]/g, '_')
    .slice(0, 120) || 'file';

r.get(
  '/projects/:id/assets',
  auth,
  wrap(async (req, res) => {
    const p = await proj(req);
    res.json({
      ok: true,
      data: await Asset.find({ project: p._id }).sort('-createdAt').limit(200),
    });
  }),
);

r.post(
  '/projects/:id/assets',
  auth,
  express.raw({ type: () => true, limit: MAX }),
  wrap(async (req, res) => {
    const p = await proj(req);
    if (!['active', 'accepted', 'in_progress', 'in_review'].includes(p.status)) {
      throw new HttpError(409, 'Project is closed');
    }

    const mime = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!TYPES[mime]) {
      throw new HttpError(
        415,
        `File type not allowed. Allowed: ${Object.keys(TYPES).join(', ')}`,
      );
    }

    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      throw new HttpError(400, 'Empty upload');
    }
    if (buf.length > MAX) {
      throw new HttpError(413, 'File too large');
    }
    if (SIG[mime] && !SIG[mime].every((b, i) => buf[i] === b)) {
      throw new HttpError(400, 'File content does not match its type');
    }

    const key = crypto.randomUUID() + TYPES[mime];
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(path.join(DIR, key), buf, { flag: 'wx' }); // throws (500) if not saved

    let a;
    const isClient = isClientUser(p, req.user);
    try {
      a = await Asset.create({
        project: p._id,
        uploader: req.user._id,
        kind: isClient ? 'reference' : 'deliverable',
        originalName: cleanName(req.query.name),
        mime,
        size: buf.length,
        storageKey: key,
      });
    } catch (e) {
      await fs.unlink(path.join(DIR, key)).catch(() => {});
      throw e;
    }

    if (a.kind === 'deliverable' && (p.creator || p.requester)) {
      notify(p.creator || p.requester, 'asset', `New deliverable on ${p.title}`, '/dashboard');
    }
    res.status(201).json({ ok: true, data: a });
  }),
);

async function asset(req) {
  const a = await Asset.findById(oid.parse(req.params.id));
  const p = a && (await Project.findById(a.project));
  if (!a || !p || !part(p, req.user)) {
    throw new HttpError(404, 'Asset not found');
  }
  return { a, p };
}

r.get(
  '/assets/:id/download',
  auth,
  wrap(async (req, res, next) => {
    const { a } = await asset(req);
    res.setHeader('Content-Type', a.mime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${a.originalName}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(path.join(DIR, a.storageKey), (err) => {
      if (err && !res.headersSent) {
        next(new HttpError(404, 'File is missing from storage'));
      }
    });
  }),
);

// Only the project's creator reviews provider deliverables
r.patch(
  '/assets/:id/review',
  auth,
  wrap(async (req, res) => {
    const { a, p } = await asset(req);
    const d = z
      .object({
        status: z.enum(['approved', 'revision_requested']),
        feedback: z.string().trim().max(2000).default(''),
      })
      .parse(req.body);

    if (!isClientUser(p, req.user)) {
      throw new HttpError(403, 'Only the creator can review deliverables');
    }
    if (a.kind !== 'deliverable' || a.status !== 'submitted') {
      throw new HttpError(409, 'This asset cannot be reviewed');
    }
    if (d.status === 'revision_requested' && !d.feedback) {
      throw new HttpError(400, 'Please explain what should change');
    }

    a.status = d.status;
    a.feedback = d.feedback;
    await a.save();

    notify(
      p.provider,
      'asset',
      d.status === 'approved'
        ? `Deliverable approved: ${a.originalName}`
        : `Revision requested: ${a.originalName}`,
      '/dashboard',
    );
    res.json({ ok: true, data: a });
  }),
);

export default r;
