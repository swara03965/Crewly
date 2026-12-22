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

import { notFound, errorHandler } from './mw.js';

// Reuse the MongoDB connection across serverless requests
let dbPromise;

async function connectDB(req, res, next) {
  try {
    // Auth/validation gates can still be tested without a database. Production
    // deployments must provide MONGODB_URI for database-backed requests.
    if (!process.env.MONGODB_URI) return next();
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

export function buildApp() {
  const app = express();

  app.use(
    helmet(),
    cors({ origin: process.env.CLIENT_ORIGIN }),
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
