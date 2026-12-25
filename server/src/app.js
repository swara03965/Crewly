import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import mongoose from 'mongoose';

import routes from './routes.js';
import collab from './collab.js';
import chat from './chat.js';
import extras from './extras.js';
import admin from './admin.js';
import account from './account.js';
import assets from './assets.js';
import payments from './payments.js';
import agency from './agency.js';

import { notFound, errorHandler, HttpError } from './mw.js';

// Reuse the MongoDB connection across serverless requests
let dbPromise;

async function connectDB(req, res, next) {
  try {
    // Auth/validation gates can still be tested without a database. Production
    // deployments must provide MONGODB_URI for database-backed requests.
    if (!process.env.MONGODB_URI) {
      if (process.env.NODE_ENV === 'production' && mongoose.connection.readyState !== 1) {
        return next(new HttpError(503, 'Database unavailable'));
      }
      return next();
    }
    if (mongoose.connection.readyState !== 1) {
      dbPromise ??= mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
      }).catch((error) => {
        dbPromise = null;
        throw error;
      });

      await dbPromise;
    }

    next();
  } catch (error) {
    next(error);
  }
}

function corsOrigin(origin, cb) {
  if (!origin) return cb(null, true);
  const allowed = (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.VERCEL_URL) allowed.push(`https://${process.env.VERCEL_URL}`);
  if (process.env.NODE_ENV !== 'production') {
    allowed.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }
  if (!allowed.length || allowed.includes(origin)) return cb(null, true);
  return cb(new HttpError(403, 'CORS origin not allowed'));
}

export function buildApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet(),
    cors({ origin: corsOrigin, credentials: true }),
    express.json({ limit: '100kb' }),
  );

  // API responses contain user-specific data and must never be served stale.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_q, r) => r.json({ ok: true }));

  // Connect to MongoDB before processing database-backed requests.
  app.use(connectDB);

  app.use(
    '/api',
    routes,
    collab,
    chat,
    extras,
    admin,
    account,
    assets,
    payments,
    agency,
  );

  app.use(notFound, errorHandler);

  return app;
}

// Vercel serverless entry point
const app = buildApp();

export default app;
