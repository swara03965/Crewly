import 'dotenv/config';
import mongoose from 'mongoose';
import { buildApp } from './app.js';

for (const k of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[k]) {
    console.error(`Missing env ${k}`);
    process.exit(1);
  }
}

await mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 8000,
  connectTimeoutMS: 8000,
});
buildApp().listen(process.env.PORT || 4000, () => console.log('CREWLY API up'));
