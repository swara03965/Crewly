// Needs MongoDB binaries (mongodb-memory-server downloads them). Run locally: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { start } from './http.mjs';

let mongo;
let s;
const pw = 'longenoughpass1';

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  s = await start();
});

test.after(async () => {
  s.close();
  await mongoose.disconnect();
  await mongo.stop();
});

const join = async (name, role) =>
  (
    await s.call('/auth/signup', {
      method: 'POST',
      body: { name, email: `${name}@x.co`.toLowerCase(), password: pw, role },
    })
  ).json.data;

test('request -> proposal -> accept -> project, with access control', async () => {
  const c = await join('Cre', 'creator');
  const p = await join('Pro', 'provider');
  const o = await join('Out', 'creator');
  const profile = (await s.call('/providers', {})).json.data[0];

  const rq = await s.call('/requests', {
    method: 'POST',
    token: c.token,
    body: {
      providerProfileId: profile._id,
      title: 'Edit video',
      brief: 'Ten minute edit please',
    },
  });
  assert.equal(rq.status, 201);

  assert.equal(
    (
      await s.call('/requests', {
        method: 'POST',
        token: p.token,
        body: {
          providerProfileId: profile._id,
          title: 'x',
          brief: 'nope nope nope',
        },
      })
    ).status,
    403,
  ); // providers can't send requests

  const pr = await s.call(`/requests/${rq.json.data._id}/proposals`, {
    method: 'POST',
    token: p.token,
    body: { price: 300 },
  });
  assert.equal(pr.status, 201);

  assert.equal(
    (
      await s.call(`/proposals/${pr.json.data._id}/accept`, {
        method: 'POST',
        token: o.token,
      })
    ).status,
    409,
  ); // outsider can't accept

  const ok = await s.call(`/proposals/${pr.json.data._id}/accept`, {
    method: 'POST',
    token: c.token,
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.data.budget, 300);

  assert.equal(
    (
      await s.call(`/proposals/${pr.json.data._id}/accept`, {
        method: 'POST',
        token: c.token,
      })
    ).status,
    409,
  ); // no double accept

  const id = ok.json.data._id;
  assert.equal((await s.call(`/projects/${id}`, { token: o.token })).status, 404); // outsider can't see project
  assert.equal(
    (
      await s.call(`/projects/${id}/status`, {
        method: 'PATCH',
        token: c.token,
        body: { status: 'completed' },
      })
    ).status,
    403,
  ); // can't approve before review
});

// ---- Extended DB-backed checks (written, NOT yet run) ----
async function completedProject(tag) {
  const c = await join(`C${tag}`, 'creator');
  const p = await join(`P${tag}`, 'provider');
  const profile = (await s.call('/providers?limit=50')).json.data.find(
    (x) => x.user.name === `P${tag}`,
  );
  const rq = (
    await s.call('/requests', {
      method: 'POST',
      token: c.token,
      body: {
        providerProfileId: profile._id,
        title: 'Job',
        brief: 'A reasonably long brief',
      },
    })
  ).json.data;
  const pr = (
    await s.call(`/requests/${rq._id}/proposals`, {
      method: 'POST',
      token: p.token,
      body: { price: 200 },
    })
  ).json.data;
  const proj = (
    await s.call(`/proposals/${pr._id}/accept`, {
      method: 'POST',
      token: c.token,
    })
  ).json.data;
  await s.call(`/projects/${proj._id}/status`, {
    method: 'PATCH',
    token: p.token,
    body: { status: 'in_review' },
  });
  await s.call(`/projects/${proj._id}/status`, {
    method: 'PATCH',
    token: c.token,
    body: { status: 'completed' },
  });
  return { c, p, proj };
}

test('reviews: only participants, once each, only after completion', async () => {
  const { c, p, proj } = await completedProject('r1');
  const o = await join('Outr1', 'creator');

  assert.equal(
    (
      await s.call(`/projects/${proj._id}/reviews`, {
        method: 'POST',
        token: o.token,
        body: { rating: 5 },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await s.call(`/projects/${proj._id}/reviews`, {
        method: 'POST',
        token: c.token,
        body: { rating: 5, comment: 'Great' },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await s.call(`/projects/${proj._id}/reviews`, {
        method: 'POST',
        token: c.token,
        body: { rating: 1 },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await s.call(`/projects/${proj._id}/reviews`, {
        method: 'POST',
        token: p.token,
        body: { rating: 4 },
      })
    ).status,
    201,
  );

  const cProjs = await s.call('/projects', { token: c.token });
  assert.equal(
    cProjs.json.data.find((x) => x._id === proj._id)?.myReview?.rating,
    5,
  );
});

test('provider rich profile & listings across categories', async () => {
  const p = await join('RichPro', 'provider');
  const put = await s.call('/providers/me/profile', {
    method: 'PUT',
    token: p.token,
    body: {
      headline: 'Senior Brand Deal Pro',
      services: ['brand-deals', 'talent-management'],
      skills: ['Rate Cards', 'Media Kits'],
      languages: ['English', 'Hindi'],
      location: 'Mumbai, India',
      rateType: 'per-project',
      portfolioLinks: [{ label: 'Media Kit', url: 'https://example.com/kit' }],
      priceMin: 10000,
      priceMax: 50000,
    },
  });
  assert.equal(put.status, 200);
  assert.equal(put.json.data.location, 'Mumbai, India');

  const lst = await s.call('/listings', {
    method: 'POST',
    token: p.token,
    body: {
      title: 'Brand Media Kit',
      category: 'brand-deals',
      price: 9500,
      deliveryDays: 4,
      deliverables: ['PDF Deck', 'Rate Card'],
    },
  });
  assert.equal(lst.status, 201);
  assert.equal(lst.json.data.deliverables.length, 2);
});

test('calendar: outsiders cannot read or edit items; assignee needs a project', async () => {
  const c = await join('Calc', 'creator');
  const o = await join('Calo', 'creator');

  const it = await s.call('/content', {
    method: 'POST',
    token: c.token,
    body: { title: 'Post', dueDate: '2030-01-05T12:00:00Z' },
  });
  assert.equal(it.status, 201);

  assert.equal(
    (
      await s.call(`/content/${it.json.data._id}`, {
        method: 'PATCH',
        token: o.token,
        body: { status: 'Approved' },
      })
    ).status,
    404,
  );
  assert.equal(
    (await s.call('/content', { token: o.token })).json.data.length,
    0,
  );
  assert.equal(
    (
      await s.call('/content', {
        method: 'POST',
        token: c.token,
        body: { title: 'X', dueDate: '2030-01-05', assignee: o.user.id },
      })
    ).status,
    400,
  );
});

test('invoices: provider only, amount from project budget, one per project, creator pays (demo)', async () => {
  process.env.PAYMENTS_DEMO = 'true';
  const { c, p, proj } = await completedProject('i1');

  assert.equal(
    (await s.call(`/projects/${proj._id}/invoice`, { method: 'POST', token: c.token }))
      .status,
    403,
  );

  const inv = await s.call(`/projects/${proj._id}/invoice`, {
    method: 'POST',
    token: p.token,
    body: { amount: 1 },
  });
  assert.equal(inv.status, 201);
  assert.equal(inv.json.data.amount, 200);

  assert.equal(
    (await s.call(`/projects/${proj._id}/invoice`, { method: 'POST', token: p.token }))
      .status,
    409,
  );
  assert.equal(
    (
      await s.call(`/payments/${inv.json.data._id}/pay-demo`, {
        method: 'POST',
        token: p.token,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await s.call(`/payments/${inv.json.data._id}/pay-demo`, {
        method: 'POST',
        token: c.token,
      })
    ).status,
    200,
  );
});

test('agency: members see only assigned work', async () => {
  const a = await join('Agy', 'agency');
  const m = await join('Mem', 'provider');
  const n = await join('Non', 'provider');

  assert.equal(
    (
      await s.call('/agency', {
        method: 'POST',
        token: a.token,
        body: { name: 'Ag' },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await s.call('/agency/team/invite', {
        method: 'POST',
        token: a.token,
        body: { email: 'mem@x.co' },
      })
    ).status,
    201,
  );

  const inv = (await s.call('/invitations', { token: m.token })).json.data[0];
  assert.equal(
    (await s.call(`/invitations/${inv._id}/accept`, { method: 'POST', token: m.token }))
      .status,
    200,
  );

  const c1 = (
    await s.call('/agency/clients', {
      method: 'POST',
      token: a.token,
      body: { name: 'Assigned', assignedTo: [m.user.id] },
    })
  ).json.data;
  await s.call('/agency/clients', {
    method: 'POST',
    token: a.token,
    body: { name: 'Hidden' },
  });

  assert.deepEqual(
    (await s.call('/agency/clients', { token: m.token })).json.data.map(
      (x) => x.name,
    ),
    ['Assigned'],
  );
  assert.equal(
    (await s.call('/agency/clients', { token: n.token })).status,
    404,
  );
  assert.equal(
    (
      await s.call('/agency/clients', {
        method: 'POST',
        token: m.token,
        body: { name: 'X' },
      })
    ).status,
    403,
  );

  const d = (
    await s.call('/agency/deliverables', {
      method: 'POST',
      token: a.token,
      body: { client: c1._id, title: 'D', assignee: m.user.id },
    })
  ).json.data;
  assert.equal(
    (
      await s.call(`/agency/deliverables/${d._id}`, {
        method: 'PATCH',
        token: m.token,
        body: { title: 'hack' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await s.call(`/agency/deliverables/${d._id}`, {
        method: 'PATCH',
        token: m.token,
        body: { status: 'done' },
      })
    ).status,
    200,
  );
});
