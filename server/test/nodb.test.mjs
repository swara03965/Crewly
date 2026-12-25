// Runs without a database: validation and auth gates fire before any DB access.
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { start } from './http.mjs';

let s;
test.before(async () => {
  delete process.env.MONGODB_URI;
  s = await start();
});
test.after(() => s?.close());

const good = {
  name: 'Test User',
  email: 'a@b.co',
  password: 'longenoughpass1',
};

test('signup rejects admin role (no self-assigned admin)', async () =>
  assert.equal(
    (
      await s.call('/auth/signup', {
        method: 'POST',
        body: { ...good, role: 'admin' },
      })
    ).status,
    400,
  ));

test('signup rejects short password', async () =>
  assert.equal(
    (
      await s.call('/auth/signup', {
        method: 'POST',
        body: { ...good, password: 'short', role: 'creator' },
      })
    ).status,
    400,
  ));

test('signup rejects bad email', async () =>
  assert.equal(
    (
      await s.call('/auth/signup', {
        method: 'POST',
        body: { ...good, email: 'nope', role: 'creator' },
      })
    ).status,
    400,
  ));

for (const [m, p] of [
  ['GET', '/auth/me'],
  ['GET', '/requests'],
  ['GET', '/projects'],
  ['GET', '/conversations'],
  ['GET', '/notifications'],
  ['GET', '/admin/users'],
  ['POST', '/proposals/aaaaaaaaaaaaaaaaaaaaaaaa/accept'],
  ['PUT', '/providers/me/profile'],
]) {
  test(`${m} ${p} requires auth`, async () =>
    assert.equal((await s.call(p, { method: m })).status, 401));
}

test('forged token is rejected', async () =>
  assert.equal(
    (
      await s.call('/admin/users', {
        token: jwt.sign({ sub: 'x', role: 'admin' }, 'wrong-secret'),
      })
    ).status,
    401,
  ));

test('auth endpoints work behind proxy headers without rate-limit crash', async () => {
  const res = await s.call('/auth/login', {
    method: 'POST',
    body: { email: 'bad', password: 'x' },
    headers: { 'X-Forwarded-For': '203.0.113.10' },
  });
  assert.equal(res.status, 400);
});

test('discover rejects invalid sort', async () =>
  assert.equal((await s.call('/providers?sort=$where')).status, 400));

test('unknown route is 404 JSON', async () => {
  const r = await s.call('/nope');
  assert.equal(r.status, 404);
  assert.equal(r.json.ok, false);
});

test('content and reviews require auth / valid ids', async () => {
  assert.equal((await s.call('/content')).status, 401);
  assert.equal((await s.call('/content', { method: 'POST', body: {} })).status, 401);
  assert.equal(
    (
      await s.call('/projects/aaaaaaaaaaaaaaaaaaaaaaaa/reviews', {
        method: 'POST',
        body: { rating: 5 },
      })
    ).status,
    401,
  );
  assert.equal((await s.call('/providers/zzz/reviews')).status, 400);
});

test('reports and admin moderation require auth', async () => {
  for (const [m, p] of [
    ['POST', '/reports'],
    ['GET', '/admin/metrics'],
    ['GET', '/admin/providers'],
    ['GET', '/admin/reports'],
    ['GET', '/admin/audit'],
    ['DELETE', '/admin/reviews/aaaaaaaaaaaaaaaaaaaaaaaa'],
  ]) {
    assert.equal((await s.call(p, { method: m })).status, 401, `${m} ${p}`);
  }
});

test('provider self-service routes require auth', async () => {
  assert.equal((await s.call('/providers/me/profile')).status, 401);
  assert.equal((await s.call('/listings/mine')).status, 401);
  assert.equal(
    (await s.call('/listings', { method: 'POST', body: {} })).status,
    401,
  );
});

test('account recovery, settings and contact validation', async () => {
  assert.equal(
    (await s.call('/auth/forgot', { method: 'POST', body: { email: 'bad' } })).status,
    400,
  );
  assert.equal(
    (
      await s.call('/auth/reset', {
        method: 'POST',
        body: { token: 'x'.repeat(30), password: 'short' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await s.call('/contact', {
        method: 'POST',
        body: { name: 'A', email: 'bad', message: 'hi' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await s.call('/auth/me', {
        method: 'PATCH',
        body: { name: 'New Name' },
      })
    ).status,
    401,
  );
  assert.equal(
    (await s.call('/auth/change-password', { method: 'POST', body: {} })).status,
    401,
  );
  assert.equal((await s.call('/admin/contact')).status, 401);
});

test('asset routes require auth', async () => {
  for (const [m, p] of [
    ['GET', '/projects/aaaaaaaaaaaaaaaaaaaaaaaa/assets'],
    ['POST', '/projects/aaaaaaaaaaaaaaaaaaaaaaaa/assets'],
    ['GET', '/assets/aaaaaaaaaaaaaaaaaaaaaaaa/download'],
    ['PATCH', '/assets/aaaaaaaaaaaaaaaaaaaaaaaa/review'],
  ]) {
    assert.equal((await s.call(p, { method: m })).status, 401, `${m} ${p}`);
  }
});

test('payment routes require auth', async () => {
  for (const [m, p] of [
    ['GET', '/payments'],
    ['POST', '/projects/aaaaaaaaaaaaaaaaaaaaaaaa/invoice'],
    ['POST', '/payments/aaaaaaaaaaaaaaaaaaaaaaaa/pay-demo'],
  ]) {
    assert.equal((await s.call(p, { method: m })).status, 401, `${m} ${p}`);
  }
});

test('agency routes require auth', async () => {
  for (const [m, p] of [
    ['GET', '/agency/mine'],
    ['POST', '/agency'],
    ['GET', '/agency/overview'],
    ['GET', '/agency/team'],
    ['POST', '/agency/team/invite'],
    ['GET', '/agency/clients'],
    ['POST', '/agency/clients'],
    ['GET', '/agency/deliverables'],
    ['GET', '/invitations'],
    ['POST', '/invitations/aaaaaaaaaaaaaaaaaaaaaaaa/accept'],
  ]) {
    assert.equal((await s.call(p, { method: m })).status, 401, `${m} ${p}`);
  }
});

test('prefs and creator profile require auth', async () => {
  for (const [m, p] of [
    ['GET', '/auth/prefs'],
    ['PATCH', '/auth/prefs'],
    ['GET', '/creators/me/profile'],
    ['PUT', '/creators/me/profile'],
  ]) {
    assert.equal((await s.call(p, { method: m })).status, 401, `${m} ${p}`);
  }
});
