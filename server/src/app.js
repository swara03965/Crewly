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
    if (mongoose.connection.readyState !== 1) {
      dbPromise ??= mongoose.connect(process.env.MONGODB_URI).catch((error) => {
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

  // Connect to MongoDB before processing requests
  app.use(connectDB);

  app.use(
    helmet(),
    cors({ origin: process.env.CLIENT_ORIGIN }),
    express.json({ limit: '100kb' }),
  );

  app.get('/api/health', (_q, r) => r.json({ ok: true }));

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
