# CREWLY — creator marketplace + operations (development build)
Rename the brand in `client/src/brand.ts` and `client/src/Layout.tsx` (search "CREWLY").

## Quick start (everything in this folder)
```
docker compose up -d        # MongoDB (or use your own and edit server/.env)
npm run install:all
npm run seed                # demo providers + admin from server/.env
npm run dev:server          # terminal 1 -> http://localhost:4000
npm run dev:client          # terminal 2 -> http://localhost:5173
```
`server/.env` is included for local development (generated JWT secret, local Mongo URI, a generated admin login). It is gitignored; make new values for anything shared or deployed. `server/.env.example` documents every variable.
The database itself is not shipped: MongoDB runs from `docker-compose.yml` and `npm run seed` fills it with labelled demo data.

## Stack
React + TypeScript + Vite + Tailwind (client) · Node + Express + Mongoose + MongoDB (server) · JWT (15 min) + bcrypt · zod validation.

## Install & run (development)
```
# MongoDB must be running locally or reachable via MONGODB_URI
cd server && cp .env.example .env     # set JWT_SECRET (long random string); set ADMIN_EMAIL/ADMIN_PASSWORD to seed an admin
npm install && npm run seed && npm run dev      # API on :4000
cd ../client && npm install && npm run dev      # app on :5173 (proxies /api)
```
`npm run seed` creates 3 clearly labelled DEMO providers (random passwords printed once, `isDemo: true`) and, if env is set, an admin.
Tip: if `npm install` fails with ENOSYS/symlink errors, install on a normal local disk.

## Tests
`cd server && npm run test:nodb` — validation and auth-gate tests, no database needed (22 passing when last run).
`npm test` — also runs `test/flows.test.mjs` (needs `mongodb-memory-server`, which downloads MongoDB binaries). **Written but never executed** (the build environment had no MongoDB): request → proposal → accept → project, reviews, calendar, invoices, agency access. Expect to fix some failures on first run.

## Deployment
1. Build client: `cd client && npm run build` → serve `client/dist` from a static host/CDN and route `/api` to the server (or add a reverse proxy).
2. Server: `NODE_ENV=production`, strong `JWT_SECRET`, `MONGODB_URI` (Atlas or similar), `CLIENT_ORIGIN` set to the real site origin, run `npm start` behind HTTPS.
3. Set `PAYMENTS_DEMO=false` in production unless you want the demo "mark paid" action.
4. Replace local-disk uploads (`server/src/assets.js`) with S3/GCS before real use; add malware scanning.
5. For Google sign-in, create a Google OAuth Web client, set `GOOGLE_CLIENT_ID` on the API and the same value as `VITE_GOOGLE_CLIENT_ID` when building the client. Add only real HTTPS origins to Google's allowed JavaScript origins.
6. Run `npm run seed` to create realistic marketplace data plus read-only Creator (Vedant), Manager (Sakshi), and Agency (Sayali) demo accounts. The login page opens them through `/api/auth/demo`; no demo password is embedded in the client.

## Features needing third-party credentials (not implemented)
- Email delivery (password reset links, notifications): add an email provider. Today reset links are printed to the server console outside production and nothing is sent in production.
- Cloud object storage for uploads.
- Real payments: a gateway in test mode, server-verified webhooks, idempotency keys. Current payments are demo records only; no money moves.
- Publishing to Instagram/YouTube etc.: not implemented. The calendar is planning only; "Published" is a manual label.

## What exists
Auth + roles (creator, provider, agency, admin; admin cannot be self-assigned) · provider discovery with filters/sort/pagination · provider and creator profile editors · listings · requests, proposals (atomic accept → project) · projects, tasks, status flow (submit / approve / revision) · assets with validation and creator review · messaging with unread counts · notifications with preferences · content calendar (month + week) · reviews (completed projects only, one each) · reports, moderation queue, audit log, admin metrics · demo invoices + earnings summary · agency workspaces (owner-managed team, client workspaces, assignments, deliverables) · public pages (legal text is a labelled template) · password reset, settings.
API reference: `API.md`.

## Known limits / not built
- Verification status: only the client build and the no-database server tests have been run. No browser testing, no MongoDB-backed testing, no accessibility audit.
- Messaging uses 10-second polling, not websockets.
- Milestones and a project timeline view are not built (projects have tasks and status only).
- Agency is not a party on marketplace projects; no manager sub-roles.
- Access tokens are not revoked on password reset/suspension until they expire (15 min), though suspended users are rejected on every request.
- No pagination UI beyond Discover; lists are capped (50-500 items).
