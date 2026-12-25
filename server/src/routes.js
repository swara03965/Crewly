import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { User, ProviderProfile } from './models.js';
import { auth, requireRole, wrap, HttpError } from './mw.js';
import { audit } from './audit.js';

const r = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});
const token = (u) => {
  if (!process.env.JWT_SECRET) {
    throw new HttpError(503, 'Authentication service is not configured');
  }
  return jwt.sign({ sub: u.id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
};
const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, isDemo: !!u.isDemo });

const googleRole = z.enum(['creator', 'manager', 'agency', 'provider']);

async function verifiedGoogle(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new HttpError(503, 'Google sign-in is not configured');

  let check;
  try {
    check = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { signal: AbortSignal.timeout(5000) },
    );
  } catch {
    throw new HttpError(503, 'Google sign-in is temporarily unavailable');
  }
  if (!check.ok) throw new HttpError(401, 'Google sign-in could not be verified');

  const claims = await check.json();
  if (
    claims.aud !== clientId ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
    String(claims.email_verified) !== 'true' ||
    !claims.sub ||
    !claims.email
  ) {
    throw new HttpError(401, 'Google sign-in could not be verified');
  }
  return claims;
}

r.post(
  '/auth/google',
  authLimiter,
  wrap(async (req, res) => {
    const d = z.object({
      credential: z.string().min(100).max(10000),
      role: googleRole.optional(),
    }).parse(req.body);
    const claims = await verifiedGoogle(d.credential);
    const email = String(claims.email).trim().toLowerCase();
    const [byGoogle, byEmail] = await Promise.all([
      User.findOne({ googleId: claims.sub }).select('+passwordHash +googleId'),
      User.findOne({ email }).select('+passwordHash +googleId'),
    ]);
    if (byGoogle && byEmail && String(byGoogle._id) !== String(byEmail._id)) {
      throw new HttpError(409, 'This Google identity is linked to another account');
    }

    let u = byGoogle || byEmail;
    if (!u) {
      if (!d.role) {
        return res.json({
          ok: true,
          data: {
            needsRoleSelection: true,
            googleProfile: {
              name: String(claims.name || email.split('@')[0]).trim().slice(0, 80),
              email,
            },
          },
        });
      }
      u = await User.create({
        name: String(claims.name || email.split('@')[0]).trim().slice(0, 80) || 'Crewly member',
        email,
        googleId: claims.sub,
        passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12),
        role: d.role,
      });
      if (u.role === 'provider') {
        await ProviderProfile.create({ user: u.id });
      }
    } else {
      if (u.status !== 'active') throw new HttpError(401, 'Account unavailable');
      if (u.googleId && u.googleId !== claims.sub) throw new HttpError(409, 'This Google account is not linked to that email');
      if (!u.googleId) {
        u.googleId = claims.sub;
        await u.save();
      }
    }

    res.json({ ok: true, data: { token: token(u), user: pub(u) } });
  }),
);

const signup = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(10).max(128),
  role: z.enum(['creator', 'manager', 'provider', 'agency']), // admin can never be self-assigned
});

const demoRoles = z.enum(['creator', 'manager', 'agency']);

r.post(
  '/auth/signup',
  authLimiter,
  wrap(async (req, res) => {
    const d = signup.parse(req.body);
    const u = await User.create({
      ...d,
      passwordHash: await bcrypt.hash(d.password, 12),
    });

    if (u.role === 'provider') {
      await ProviderProfile.create({ user: u.id });
    }

    res.status(201).json({ ok: true, data: { token: token(u), user: pub(u) } });
  }),
);

r.post(
  '/auth/login',
  authLimiter,
  wrap(async (req, res) => {
    const d = z
      .object({
        email: z.string().email().toLowerCase(),
        password: z.string().min(1),
      })
      .parse(req.body);

    const u = await User.findOne({ email: d.email }).select('+passwordHash');
    const ok = u && u.passwordHash && (await bcrypt.compare(d.password, u.passwordHash));
    if (!ok || u.status !== 'active') {
      throw new HttpError(401, 'Invalid email or password');
    }

    res.json({ ok: true, data: { token: token(u), user: pub(u) } });
  }),
);

r.post(
  '/auth/demo',
  authLimiter,
  wrap(async (req, res) => {
    const { role } = z.object({ role: demoRoles }).parse(req.body);
    const u = await User.findOne({ isDemo: true, role, status: 'active' });
    if (!u) throw new HttpError(404, 'This demo account is not available');
    res.json({ ok: true, data: { token: token(u), user: pub(u) } });
  }),
);

r.get('/auth/me', auth, (req, res) => {
  res.json({ ok: true, data: pub(req.user) });
});

// ---- Discovery (public) ----
const SORTS = {
  rating: { ratingAvg: -1 },
  newest: { createdAt: -1 },
  priceAsc: { priceMin: 1 },
  priceDesc: { priceMax: -1 },
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const q = z.object({
  q: z.string().max(100).optional(),
  service: z.string().optional(),
  niche: z.string().optional(),
  platform: z.string().optional(),
  location: z.string().max(80).optional(),
  language: z.string().max(40).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minExp: z.coerce.number().min(0).optional(),
  availability: z.enum(['available', 'limited', 'unavailable']).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  verified: z.enum(['true', 'false']).optional(),
  sort: z.enum(Object.keys(SORTS)).default('rating'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

r.get(
  '/providers',
  wrap(async (req, res) => {
    const p = q.parse(req.query);
    const f = { published: true };

    if (p.q) {
      const rx = new RegExp(esc(p.q.trim()), 'i');
      const matchingUsers = await User.find({
        name: rx,
        role: 'provider',
        status: 'active',
      })
        .select('_id')
        .lean();

      f.$or = [
        { headline: rx },
        { bio: rx },
        { skills: rx },
        { niches: rx },
        { platforms: rx },
        { location: rx },
        ...(matchingUsers.length
          ? [{ user: { $in: matchingUsers.map((u) => u._id) } }]
          : []),
      ];
    }

    if (p.service) {
      f.services = p.service;
    }
    if (p.niche) {
      f.niches = new RegExp(esc(p.niche.trim()), 'i');
    }
    if (p.platform) {
      f.platforms = new RegExp(esc(p.platform.trim()), 'i');
    }
    if (p.location) {
      f.location = new RegExp(esc(p.location.trim()), 'i');
    }
    if (p.language) {
      f.languages = new RegExp(esc(p.language.trim()), 'i');
    }
    if (p.availability) {
      f.availability = p.availability;
    }
    if (p.verified) {
      f.verified = p.verified === 'true';
    }
    if (p.minExp != null) {
      f.experienceYears = { $gte: p.minExp };
    }
    if (p.minRating != null) {
      f.ratingAvg = { $gte: p.minRating };
    }
    if (p.minPrice != null) {
      f.priceMax = { $gte: p.minPrice };
    }
    if (p.maxPrice != null) {
      f.priceMin = { $lte: p.maxPrice };
    }

    const [items, total] = await Promise.all([
      ProviderProfile.find(f)
        .sort(SORTS[p.sort])
        .skip((p.page - 1) * p.limit)
        .limit(p.limit)
        .populate('user', 'name'),
      ProviderProfile.countDocuments(f),
    ]);

    res.json({
      ok: true,
      data: items,
      meta: {
        page: p.page,
        limit: p.limit,
        total,
        pages: Math.ceil(total / p.limit),
      },
    });
  }),
);

r.get(
  '/providers/:id',
  wrap(async (req, res) => {
    const pr = await ProviderProfile.findOne({
      _id: req.params.id,
      published: true,
    }).populate('user', 'name');
    if (!pr) {
      throw new HttpError(404, 'Profile not found');
    }

    res.json({ ok: true, data: pr });
  }),
);

// ---- Own provider profile (owner only; `verified` and `user` are never client-writable) ----
const profile = z
  .object({
    headline: z.string().max(120),
    bio: z.string().max(2000),
    services: z
      .array(
        z.enum([
          'social-media',
          'video-editing',
          'thumbnails',
          'talent-management',
          'brand-deals',
          'agency',
        ]),
      )
      .max(6),
    niches: z.array(z.string().max(40)).max(15),
    platforms: z.array(z.string().max(40)).max(10),
    skills: z.array(z.string().max(40)).max(15),
    languages: z.array(z.string().max(40)).max(10),
    location: z.string().max(80),
    responseTime: z.string().max(40),
    rateType: z.enum([
      'per-project',
      'per-video',
      'per-month',
      'per-thumbnail',
    ]),
    portfolioLinks: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(60),
          url: z
            .string()
            .trim()
            .url()
            .max(300)
            .refine(
              (u) => /^https?:\/\//i.test(u),
              'URL must start with http:// or https://',
            ),
        }),
      )
      .max(8),
    priceMin: z.number().min(0),
    priceMax: z.number().min(0),
    experienceYears: z.number().min(0).max(60),
    availability: z.enum(['available', 'limited', 'unavailable']),
    published: z.boolean(),
  })
  .partial()
  .strict()
  .refine(
    (d) => d.priceMin == null || d.priceMax == null || d.priceMin <= d.priceMax,
    'priceMin must be <= priceMax',
  );

r.get(
  '/providers/me/profile',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const pr = await ProviderProfile.findOneAndUpdate(
      { user: req.user.id },
      { $setOnInsert: { user: req.user.id } },
      { new: true, upsert: true },
    );

    res.json({ ok: true, data: pr });
  }),
);

r.put(
  '/providers/me/profile',
  auth,
  requireRole('provider'),
  wrap(async (req, res) => {
    const d = profile.parse(req.body);
    const pr = await ProviderProfile.findOneAndUpdate(
      { user: req.user.id },
      { $set: d },
      { new: true, upsert: true, runValidators: true },
    );

    res.json({ ok: true, data: pr });
  }),
);

// ---- Admin ----
r.get(
  '/admin/users',
  auth,
  requireRole('admin'),
  wrap(async (req, res) => {
    const page = Math.max(1, +req.query.page || 1);
    const [items, total] = await Promise.all([
      User.find().sort('-createdAt').skip((page - 1) * 20).limit(20),
      User.countDocuments(),
    ]);

    res.json({
      ok: true,
      data: items.map((u) => ({ ...pub(u), status: u.status })),
      meta: { page, total },
    });
  }),
);

r.patch(
  '/admin/users/:id/status',
  auth,
  requireRole('admin'),
  wrap(async (req, res) => {
    const { status } = z
      .object({ status: z.enum(['active', 'suspended']) })
      .parse(req.body);
    if (req.params.id === req.user.id) {
      throw new HttpError(400, 'You cannot change your own status');
    }

    const u = await User.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true },
    );
    if (!u) {
      throw new HttpError(404, 'User not found');
    }

    audit(req.user._id, `user.${status}`, 'user', u.id);
    res.json({ ok: true, data: { id: u.id, status: u.status } });
  }),
);

r.patch(
  '/admin/providers/:id/verify',
  auth,
  requireRole('admin'),
  wrap(async (req, res) => {
    const { verified } = z.object({ verified: z.boolean() }).parse(req.body);
    const pr = await ProviderProfile.findByIdAndUpdate(
      req.params.id,
      { verified },
      { new: true },
    );
    if (!pr) {
      throw new HttpError(404, 'Profile not found');
    }

    audit(
      req.user._id,
      verified ? 'provider.verified' : 'provider.unverified',
      'provider',
      pr.id,
    );
    res.json({ ok: true, data: pr });
  }),
);

export default r;
