# CREWLY API

Base path `/api`. JSON in/out: `{ ok: true, data, meta? }` or `{ ok: false, error, details? }`. Send `Authorization: Bearer <token>` for protected routes.
Generated from the route definitions. "signed-in" routes additionally enforce participant/owner checks inside the handler (non-participants get 404). Uploads (`POST /projects/:id/assets`) take a raw file body with the file's Content-Type and `?name=`.

| Method | Path | Access | Source |
|---|---|---|---|
| GET | `/admin/audit` | admin | admin.js |
| GET | `/admin/contact` | admin | account.js |
| GET | `/admin/metrics` | admin | admin.js |
| PATCH | `/admin/providers/:id/published` | admin | admin.js |
| PATCH | `/admin/providers/:id/verify` | admin | routes.js |
| GET | `/admin/reports` | admin | admin.js |
| PATCH | `/admin/reports/:id` | admin | admin.js |
| DELETE | `/admin/reviews/:id` | admin | admin.js |
| GET | `/admin/users` | admin | routes.js |
| PATCH | `/admin/users/:id/status` | admin | routes.js |
| PATCH | `/agency` | agency | agency.js |
| POST | `/agency` | agency | agency.js |
| GET | `/agency/clients` | signed-in | agency.js |
| POST | `/agency/clients` | agency | agency.js |
| DELETE | `/agency/clients/:id` | agency | agency.js |
| PATCH | `/agency/clients/:id` | agency | agency.js |
| GET | `/agency/deliverables` | signed-in | agency.js |
| POST | `/agency/deliverables` | agency | agency.js |
| DELETE | `/agency/deliverables/:id` | agency | agency.js |
| PATCH | `/agency/deliverables/:id` | signed-in | agency.js |
| GET | `/agency/mine` | signed-in | agency.js |
| GET | `/agency/overview` | agency | agency.js |
| GET | `/manager/overview` | manager | agency.js |
| GET | `/agency/team` | agency | agency.js |
| DELETE | `/agency/team/:id` | agency | agency.js |
| POST | `/agency/team/invite` | agency | agency.js |
| GET | `/assets/:id/download` | signed-in | assets.js |
| PATCH | `/assets/:id/review` | signed-in | assets.js |
| POST | `/auth/change-password` | signed-in | account.js |
| POST | `/auth/forgot` | public | account.js |
| POST | `/auth/login` | signed-in | routes.js |
| POST | `/auth/google` | public | routes.js; verifies Google ID tokens server-side |
| POST | `/auth/demo` | public | routes.js; server-selected read-only demo account |
| GET | `/auth/me` | signed-in | routes.js |
| PATCH | `/auth/me` | signed-in | account.js |
| GET | `/auth/prefs` | signed-in | account.js |
| PATCH | `/auth/prefs` | signed-in | account.js |
| POST | `/auth/reset` | public | account.js |
| POST | `/auth/signup` | signed-in | routes.js |
| POST | `/contact` | public | account.js |
| GET | `/content` | signed-in | extras.js |
| POST | `/content` | signed-in | extras.js |
| DELETE | `/content/:id` | signed-in | extras.js |
| PATCH | `/content/:id` | signed-in | extras.js |
| GET | `/conversations` | signed-in | chat.js |
| POST | `/conversations` | signed-in | chat.js |
| GET | `/conversations/:id/messages` | signed-in | chat.js |
| POST | `/conversations/:id/messages` | signed-in | chat.js |
| GET | `/creators/me/profile` | creator | account.js |
| PUT | `/creators/me/profile` | creator | account.js |
| GET | `/invitations` | signed-in | agency.js |
| POST | `/invitations/accept` | signed-in | agency.js; validates hashed, expiring token and invited email |
| POST | `/invitations/:id/:action(accept|decline)` | provider | agency.js |
| GET | `/listings` | public | collab.js |
| POST | `/listings` | provider | collab.js |
| DELETE | `/listings/:id` | provider | collab.js |
| PATCH | `/listings/:id` | provider | collab.js |
| GET | `/listings/mine` | provider | collab.js |
| GET | `/notifications` | signed-in | chat.js |
| POST | `/notifications/read-all` | signed-in | chat.js |
| GET | `/payments` | creator,provider | payments.js |
| POST | `/payments/:id/pay-demo` | creator | payments.js |
| GET | `/projects` | creator,provider | collab.js |
| GET | `/projects/:id` | signed-in | collab.js |
| GET | `/projects/:id/assets` | signed-in | assets.js |
| POST | `/projects/:id/assets` | signed-in | assets.js |
| POST | `/projects/:id/invoice` | provider | payments.js |
| POST | `/projects/:id/reviews` | signed-in | extras.js |
| PATCH | `/projects/:id/status` | signed-in | collab.js |
| POST | `/projects/:id/tasks` | signed-in | collab.js |
| PATCH | `/projects/:id/tasks/:taskId` | signed-in | collab.js |
| POST | `/proposals/:id/accept` | creator | collab.js |
| POST | `/proposals/:id/decline` | creator | collab.js |
| GET | `/providers` | public | routes.js |
| GET | `/providers/:id` | public | routes.js |
| GET | `/providers/:id/reviews` | public | extras.js |
| GET | `/providers/me/profile` | provider | routes.js |
| PUT | `/providers/me/profile` | provider | routes.js |
| POST | `/reports` | signed-in | admin.js |
| GET | `/requests` | creator,provider | collab.js |
| POST | `/requests` | creator | collab.js |
| POST | `/requests/:id/cancel` | creator | collab.js |
| POST | `/requests/:id/decline` | provider | collab.js |
| POST | `/requests/:id/proposals` | provider | collab.js |
| PATCH | `/reviews/:id` | signed-in | extras.js |
