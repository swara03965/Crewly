// Runs against an isolated MongoDB instance. No development database is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { start } from './http.mjs';

let mongo;
let s;
const pw = 'longenoughpass1';

test.before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { args: ['--nounixsocket'] } });
  // Override any inherited URI before starting the app; never use a developer database.
  process.env.MONGODB_URI = mongo.getUri();
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  await mongoose.connect(process.env.MONGODB_URI);
  // Wait for unique indexes before exercising duplicate-review protection.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  s = await start();
});

test.after(async () => {
  try {
    await s?.close();
  } finally {
    try {
      await mongoose.disconnect();
    } finally {
      await mongo?.stop();
    }
  }
});

// Assert setup requests too, so failures identify the actual endpoint.
async function request(path, options, status = 200) {
  const res = await s.call(path, options);
  assert.equal(res.status, status, `${options?.method || 'GET'} ${path}: ${res.json.error || 'unexpected response'}`);
  assert.equal(res.json.ok, status < 400);
  return res.json.data;
}

const join = (name, role) => request('/auth/signup', {
  method: 'POST',
  body: { name, email: `${name}@example.test`.toLowerCase(), password: pw, role },
}, 201);

async function providerProfile(provider) {
  const profiles = await request('/providers?limit=50');
  const profile = profiles.find((x) => x.user._id === provider.user.id);
  assert.ok(profile, 'new provider profile is discoverable');
  return profile;
}

test('request -> proposal -> accept -> project, with access control', async () => {
  const c = await join('Cre', 'creator');
  const p = await join('Pro', 'provider');
  const o = await join('Out', 'creator');
  const profile = await providerProfile(p);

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
  assert.equal(rq.json.data.creator, c.user.id);
  assert.equal(rq.json.data.provider, p.user.id);
  assert.equal(rq.json.data.status, 'pending');
  assert.equal((await request('/requests', { token: o.token })).length, 0);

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
  assert.equal(pr.json.data.request, rq.json.data._id);
  assert.equal(pr.json.data.provider, p.user.id);
  assert.equal(pr.json.data.status, 'submitted');
  await request(`/requests/${rq.json.data._id}/proposals`, {
    method: 'POST', token: p.token, body: { price: 450 },
  }, 409);

  assert.equal(
    (
      await s.call(`/proposals/${pr.json.data._id}/accept`, {
        method: 'POST',
        token: o.token,
      })
    ).status,
    403,
  ); // outsider can't accept

  const ok = await s.call(`/proposals/${pr.json.data._id}/accept`, {
    method: 'POST',
    token: c.token,
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.data.budget, 300);
  assert.equal(ok.json.data.status, 'active');
  assert.equal(ok.json.data.request, rq.json.data._id);
  assert.equal(ok.json.data.proposal, pr.json.data._id);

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
  const projects = await request('/projects', { token: c.token });
  assert.deepEqual(projects.map((x) => x._id), [id]);
  const requests = await request('/requests', { token: c.token });
  assert.equal(requests[0].status, 'accepted');
  assert.equal(requests[0].proposals[0].status, 'accepted');

  const taskPath = `/projects/${id}/tasks`;
  await request(taskPath, { method: 'POST', token: o.token, body: { title: 'Outsider task' } }, 404);
  await request(taskPath, { method: 'POST', token: c.token, body: { title: 'Edit draft', assignee: o.user.id } }, 400);
  const withTask = await request(taskPath, {
    method: 'POST', token: c.token, body: { title: 'Edit draft', assignee: p.user.id },
  }, 201);
  const task = withTask.tasks[0];
  assert.equal(task.status, 'todo');
  assert.equal(task.assignee, p.user.id);
  await request(`${taskPath}/${task._id}`, { method: 'PATCH', token: o.token, body: { status: 'done' } }, 404);
  const done = await request(`${taskPath}/${task._id}`, {
    method: 'PATCH', token: p.token, body: { status: 'done' },
  });
  assert.equal(done.tasks[0].status, 'done');
  const statusPath = `/projects/${id}/status`;
  await request(statusPath, { method: 'PATCH', token: c.token, body: { status: 'in_review' } }, 403);
  await request(`/projects/${id}/reviews`, { method: 'POST', token: c.token, body: { rating: 5 } }, 409);
  assert.equal((await request(statusPath, { method: 'PATCH', token: p.token, body: { status: 'in_review' } })).status, 'in_review');
  await request(statusPath, { method: 'PATCH', token: p.token, body: { status: 'completed' } }, 403);
  assert.equal((await request(statusPath, { method: 'PATCH', token: c.token, body: { status: 'active' } })).status, 'active');
  await request(statusPath, { method: 'PATCH', token: p.token, body: { status: 'in_review' } });
  assert.equal((await request(statusPath, { method: 'PATCH', token: c.token, body: { status: 'completed' } })).status, 'completed');
  const saved = await request(`/projects/${id}`, { token: p.token });
  assert.equal(saved.status, 'completed');
  assert.equal(saved.tasks[0].status, 'done');
  await request(taskPath, { method: 'POST', token: c.token, body: { title: 'Closed project task' } }, 409);
});

async function completedProject(tag) {
  const c = await join(`C${tag}`, 'creator');
  const p = await join(`P${tag}`, 'provider');
  const profile = await providerProfile(p);
  const rq = await request('/requests', {
    method: 'POST', token: c.token,
    body: { providerProfileId: profile._id, title: 'Job', brief: 'A reasonably long brief' },
  }, 201);
  const pr = await request(`/requests/${rq._id}/proposals`, {
    method: 'POST', token: p.token, body: { price: 200 },
  }, 201);
  const proj = await request(`/proposals/${pr._id}/accept`, { method: 'POST', token: c.token }, 201);
  const path = `/projects/${proj._id}/status`;
  assert.equal((await request(path, { method: 'PATCH', token: p.token, body: { status: 'in_review' } })).status, 'in_review');
  assert.equal((await request(path, { method: 'PATCH', token: c.token, body: { status: 'completed' } })).status, 'completed');
  return { c, p, proj };
}

test('reviews: only participants, once each, only after completion', async () => {
  const { c, p, proj } = await completedProject('r1');
  const o = await join('Outr1', 'creator');
  for (const rating of [0, 6, 2.5]) {
    await request(`/projects/${proj._id}/reviews`, { method: 'POST', token: c.token, body: { rating } }, 400);
  }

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

  const profile = await providerProfile(p);
  assert.equal(profile.ratingCount, 1);
  assert.equal(profile.ratingAvg, 5);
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
  const itemPath = `/content/${it.json.data._id}`;
  const changed = await request(itemPath, { method: 'PATCH', token: c.token, body: { status: 'Approved' } });
  assert.equal(changed.status, 'Approved');
  assert.equal((await request('/content', { token: c.token }))[0].status, 'Approved');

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
  await request(itemPath, { method: 'DELETE', token: o.token }, 404);
  await request(itemPath, { method: 'DELETE', token: c.token });
  assert.equal((await request('/content', { token: c.token })).length, 0);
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
  assert.equal(inv.json.data.status, 'invoiced');
  assert.equal((await request('/payments', { token: c.token })).summary.invoiced, 200);
  assert.equal((await request('/payments', { token: p.token })).items[0]._id, inv.json.data._id);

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
  const payments = await request('/payments', { token: c.token });
  assert.equal(payments.items[0].status, 'paid_demo');
  assert.equal(payments.summary.paidDemo, 200);
  await request(`/payments/${inv.json.data._id}/pay-demo`, { method: 'POST', token: c.token }, 409);
});

test('agency: members see only assigned work', async () => {
  const a = await join('Agy', 'agency');
  const m = await join('Mem', 'manager');
  const n = await join('Non', 'provider');
  const outsider = await join('AgencyOutsider', 'manager');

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
  const invitation = await request('/agency/team/invite', {
    method: 'POST', token: a.token, body: { email: m.user.email, role: 'manager' },
  }, 201);
  const token = new URL(invitation.inviteUrl).searchParams.get('token');
  assert.ok(token);
  assert.equal((await request('/invitations', { token: m.token })).length, 1);
  await request('/invitations/accept', { method: 'POST', token: n.token, body: { token } }, 403);
  await request('/invitations/accept', { method: 'POST', token: outsider.token, body: { token } }, 404);
  const membership = await request('/invitations/accept', { method: 'POST', token: m.token, body: { token } });
  assert.equal(membership.status, 'active');
  assert.equal(membership.memberRole, 'manager');
  await request('/invitations/accept', { method: 'POST', token: m.token, body: { token } }, 404);

  const c1 = await request('/agency/clients', {
    method: 'POST', token: a.token, body: { name: 'Assigned', assignedTo: [m.user.id] },
  }, 201);
  const hidden = await request('/agency/clients', { method: 'POST', token: a.token, body: { name: 'Hidden' } }, 201);
  assert.equal((await request('/agency/clients', { token: a.token })).length, 2);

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

  const d = await request('/agency/deliverables', {
    method: 'POST', token: a.token, body: { client: c1._id, title: 'D', assignee: m.user.id },
  }, 201);
  const other = await request('/agency/deliverables', { method: 'POST', token: a.token, body: { client: hidden._id, title: 'Hidden deliverable' } }, 201);
  assert.deepEqual((await request('/agency/deliverables', { token: m.token })).map((x) => x._id), [d._id]);
  await request(`/agency/deliverables/${other._id}`, { method: 'PATCH', token: m.token, body: { status: 'done' } }, 404);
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
  assert.equal((await request('/agency/deliverables', { token: m.token }))[0].status, 'done');
  await request(`/agency/team/${membership._id}`, { method: 'DELETE', token: a.token });
  await request('/agency/clients', { token: m.token }, 404);
});

test('manager request -> provider proposal -> owner approval -> project completion & review', async () => {
  const a = await join('MgrAgy', 'agency');
  const mgr = await join('MgrUser', 'manager');
  const prov = await join('MgrProv', 'provider');
  const profile = (await s.call('/providers?limit=50')).json.data.find(
    (x) => x.user.name === 'MgrProv',
  );

  assert.equal(
    (
      await s.call('/agency', {
        method: 'POST',
        token: a.token,
        body: { name: 'Mgr Studio' },
      })
    ).status,
    201,
  );
  const invRes = await s.call('/agency/team/invite', {
    method: 'POST',
    token: a.token,
    body: { email: 'mgruser@x.co', role: 'manager' },
  });
  assert.equal(invRes.status, 201);
  const invs = (await s.call('/invitations', { token: mgr.token })).json.data;
  assert.equal(
    (
      await s.call(`/invitations/${invs[0]._id}/accept`, {
        method: 'POST',
        token: mgr.token,
      })
    ).status,
    200,
  );

  const client = (
    await s.call('/agency/clients', {
      method: 'POST',
      token: a.token,
      body: { name: 'Mgr Client', assignedTo: [mgr.user.id] },
    })
  ).json.data;

  const rq = await s.call('/requests', {
    method: 'POST',
    token: mgr.token,
    body: {
      providerProfileId: profile._id,
      clientId: client._id,
      title: 'Manager Edit Brief',
      brief: 'Edit four YouTube shorts for client campaign',
      budget: 5000,
    },
  });
  assert.equal(rq.status, 201);

  const pr = await s.call(`/requests/${rq.json.data._id}/proposals`, {
    method: 'POST',
    token: prov.token,
    body: { price: 5000, deliveryDays: 3, message: 'Ready to deliver' },
  });
  assert.equal(pr.status, 201);

  assert.equal(
    (
      await s.call(`/proposals/${pr.json.data._id}/request-owner-approval`, {
        method: 'POST',
        token: mgr.token,
      })
    ).status,
    200,
  );

  const approved = await s.call(
    `/proposals/${pr.json.data._id}/owner-approve`,
    { method: 'POST', token: a.token },
  );
  assert.equal(approved.status, 201);
  assert.equal(approved.json.data.status, 'active');

  const projId = approved.json.data._id;
  assert.equal(
    (
      await s.call(`/projects/${projId}/tasks`, {
        method: 'POST',
        token: mgr.token,
        body: { title: 'Kickoff assets' },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await s.call(`/projects/${projId}/status`, {
        method: 'PATCH',
        token: prov.token,
        body: { status: 'in_review' },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await s.call(`/projects/${projId}/status`, {
        method: 'PATCH',
        token: mgr.token,
        body: { status: 'completed' },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await s.call(`/projects/${projId}/reviews`, {
        method: 'POST',
        token: mgr.token,
        body: { rating: 5, comment: 'Smooth manager workflow' },
      })
    ).status,
    201,
  );
});
