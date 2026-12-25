import jwt from 'jsonwebtoken';
import { User } from './models.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const auth = wrap(async (req, _res, next) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) {
    throw new HttpError(401, 'Authentication required');
  }
  if (!process.env.JWT_SECRET) {
    throw new HttpError(503, 'Authentication service is not configured');
  }

  let p;
  try {
    p = jwt.verify(h.slice(7), process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  const user = await User.findById(p.sub);
  if (!user || user.status !== 'active') {
    throw new HttpError(401, 'Account unavailable');
  }

  req.user = user;
  next(); // role always comes from the DB, never the token or client
});

export const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : next(new HttpError(403, 'You do not have permission to do this'));

export const protectDemo = (req, _res, next) =>
  req.user?.isDemo
    ? next(new HttpError(403, 'Demo accounts are read-only'))
    : next();

export const notFound = (_req, _res, next) =>
  next(new HttpError(404, 'Route not found'));

export const errorHandler = (err, _req, res, _next) => {
  if (
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    (err.name === 'MongoServerError' && err.code === 8000)
  ) {
    return res.status(503).json({ ok: false, error: 'Database unavailable' });
  }

  if (err.name === 'ZodError') {
    return res.status(400).json({
      ok: false,
      error: 'Validation failed',
      details: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({ ok: false, error: 'Already exists' });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ ok: false, error: 'Invalid id' });
  }

  const status = err.status || 500;
  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({
    ok: false,
    error: status === 500 ? 'Something went wrong' : err.message,
  });
};
