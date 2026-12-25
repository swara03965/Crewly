import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { User, PasswordReset, ContactMessage, CreatorProfile } from './models.js';
import { auth, requireRole, protectDemo, wrap, HttpError } from './mw.js';

const r = Router();
const pw = z.string().min(10).max(128);
const lim = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

r.patch(
  '/auth/me',
  auth,
  protectDemo,
  wrap(async (req, res) => {
    // name only: role/email can never be changed here
    const { name } = z
      .object({
        name: z.string().trim().min(2).max(80),
      })
      .strict()
      .parse(req.body);

    req.user.name = name;
    await req.user.save();

    res.json({
      ok: true,
      data: {
        id: req.user.id,
        name,
        email: req.user.email,
        role: req.user.role,
        isDemo: !!req.user.isDemo,
      },
    });
  }),
);

r.post(
  '/auth/change-password',
  auth,
  protectDemo,
  lim,
  wrap(async (req, res) => {
    const d = z
      .object({
        current: z.string().min(1),
        next: pw,
      })
      .parse(req.body);

    const u = await User.findById(req.user.id).select('+passwordHash');
    if (!(await bcrypt.compare(d.current, u.passwordHash))) {
      throw new HttpError(400, 'Current password is incorrect');
    }

    u.passwordHash = await bcrypt.hash(d.next, 12);
    await u.save();

    res.json({ ok: true, data: {} });
  }),
);

// Same response whether or not the email exists (no account enumeration). No email provider is wired up:
// outside production the reset link is printed to the server console; in production nothing is sent until you add one.
r.post(
  '/auth/forgot',
  lim,
  wrap(async (req, res) => {
    const { email } = z
      .object({
        email: z.string().trim().email().toLowerCase(),
      })
      .parse(req.body);

    const u = await User.findOne({ email, status: 'active' });
    if (u) {
      const token = crypto.randomBytes(32).toString('hex');
      await PasswordReset.create({
        user: u._id,
        tokenHash: sha(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });

      if (process.env.NODE_ENV !== 'production') {
        console.log(
          `[dev] password reset link: ${process.env.CLIENT_ORIGIN}/reset-password?token=${token}`,
        );
      }
    }

    res.json({
      ok: true,
      data: {
        message: 'If that email has an account, a reset link has been prepared.',
      },
    });
  }),
);

r.post(
  '/auth/reset',
  lim,
  wrap(async (req, res) => {
    const d = z
      .object({
        token: z.string().min(20).max(200),
        password: pw,
      })
      .parse(req.body);

    const pr = await PasswordReset.findOneAndDelete({
      tokenHash: sha(d.token),
      expiresAt: { $gt: new Date() },
    }); // single use

    if (!pr) {
      throw new HttpError(400, 'This reset link is invalid or has expired');
    }

    await User.updateOne(
      { _id: pr.user },
      { passwordHash: await bcrypt.hash(d.password, 12) },
    );
    await PasswordReset.deleteMany({ user: pr.user });

    res.json({ ok: true, data: {} });
  }),
);

r.post(
  '/contact',
  lim,
  wrap(async (req, res) => {
    const d = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().email().max(200),
        message: z.string().trim().min(10).max(3000),
      })
      .parse(req.body);

    await ContactMessage.create(d);
    res.status(201).json({ ok: true, data: {} });
  }),
);

const prefsOf = (u) => ({
  messages: u.notificationPrefs?.messages !== false,
  projects: u.notificationPrefs?.projects !== false,
  invoices: u.notificationPrefs?.invoices !== false,
});

r.get('/auth/prefs', auth, (req, res) => {
  res.json({ ok: true, data: prefsOf(req.user) });
});

r.patch(
  '/auth/prefs',
  auth,
  wrap(async (req, res) => {
    const d = z
      .object({
        messages: z.boolean(),
        projects: z.boolean(),
        invoices: z.boolean(),
      })
      .partial()
      .strict()
      .parse(req.body);

    req.user.notificationPrefs = { ...prefsOf(req.user), ...d };
    await req.user.save();

    res.json({ ok: true, data: prefsOf(req.user) });
  }),
);

const cp = z
  .object({
    avatarUrl: z.string().url().max(500).or(z.literal('')),
    bio: z.string().max(2000),
    niche: z.string().max(80),
    location: z.string().max(80),
    platforms: z.array(z.string().max(40)).max(10),
    audienceSize: z.number().min(0),
    contentGoals: z.string().max(1000),
    budget: z.number().min(0),
    skills: z.array(z.string().max(40)).max(15),
    services: z.array(z.string().max(60)).max(10),
    pricing: z.string().max(500),
    availability: z.string().max(40),
    portfolio: z.array(z.object({ title: z.string().max(100), url: z.string().url().max(500) })).max(10),
  })
  .partial()
  .strict();

r.get(
  '/creators/me/profile',
  auth,
  requireRole('creator'),
  wrap(async (req, res) => {
    res.json({
      ok: true,
      data: await CreatorProfile.findOneAndUpdate(
        { user: req.user._id },
        { $setOnInsert: { user: req.user._id } },
        { new: true, upsert: true },
      ),
    });
  }),
);

r.put(
  '/creators/me/profile',
  auth,
  requireRole('creator'),
  protectDemo,
  wrap(async (req, res) => {
    res.json({
      ok: true,
      data: await CreatorProfile.findOneAndUpdate(
        { user: req.user._id },
        { $set: cp.parse(req.body) },
        { new: true, upsert: true, runValidators: true },
      ),
    });
  }),
);

r.get(
  '/admin/contact',
  auth,
  requireRole('admin'),
  wrap(async (_q, res) => {
    res.json({
      ok: true,
      data: await ContactMessage.find().sort('-createdAt').limit(100),
    });
  }),
);

export default r;
