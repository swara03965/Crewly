// Exercise real HTTP requests against a standalone, disposable MongoDB.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { start } from './http.mjs';
import { CollaborationRequest, Project, Proposal } from '../src/models.js';

let mongo;
let s;
const pw = 'longenoughpass1';

test.before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { args: ['--nounixsocket'] } });
  process.env.MONGODB_URI = mongo.getUri();
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  await mongoose.connect(process.env.MONGODB_URI);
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

async function request(path, options, status = 200) {
  const r = await s.call(path, options);
  assert.equal(r.status, status, `${options?.method || 'GET'} ${path}: ${r.json.error || 'unexpected response'}`);
  return r.json.data;
}

const join = (name, role) => request('/auth/signup', {
  method: 'POST',
  body: { name, email: `${name}@example.test`.toLowerCase(), password: pw, role },
}, 201);

async function creatorProposal(tag) {
  const c = await join(`RaceCreator${tag}`, 'creator');
  const p = await join(`RaceProvider${tag}`, 'provider');
  const profiles = await request('/providers?limit=50');
  const profile = profiles.find((x) => x.user._id === p.user.id);
  assert.ok(profile);
  const rq = await request('/requests', {
    method: 'POST', token: c.token,
    body: { providerProfileId: profile._id, title: 'One project', brief: 'Create one project per request' },
  }, 201);
  const prop = await request(`/requests/${rq._id}/proposals`, {
    method: 'POST', token: p.token, body: { price: 300 },
  }, 201);
  return { c, p, rq, prop };
}

async function assertSingleProject(rq, results) {
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const winner = results.find((r) => r.status === 201).json.data;
  assert.equal(await Project.countDocuments({ request: rq._id }), 1);
  assert.equal(await Proposal.countDocuments({ request: rq._id, status: 'accepted' }), 1);
  assert.equal((await Proposal.findById(winner.proposal)).price, winner.budget);
  assert.equal((await CollaborationRequest.findById(rq._id)).status, 'accepted');
  assert.equal(winner.status, 'active');
  return winner;
}

test('concurrent creator acceptance of the same proposal creates one project', async () => {
  const { c, rq, prop } = await creatorProposal('Same');
  const outsider = await join('RaceOtherCreator', 'creator');
  const path = `/proposals/${prop._id}/accept`;
  await request(path, { method: 'POST', token: outsider.token }, 403);
  const accept = () => s.call(path, { method: 'POST', token: c.token });
  const winner = await assertSingleProject(rq, await Promise.all([accept(), accept()]));
  assert.equal(winner.proposal, prop._id);
  await request(path, { method: 'POST', token: c.token }, 409);
});

test('concurrent acceptance of two proposals for one request creates one project', async () => {
  const { c, p, rq, prop } = await creatorProposal('Competing');
  // A legacy or concurrently submitted duplicate proposal may already exist.
  const second = await Proposal.create({
    request: rq._id, creator: c.user.id, provider: p.user.id, price: 500,
  });
  const results = await Promise.all([prop._id, second.id].map((id) =>
    s.call(`/proposals/${id}/accept`, { method: 'POST', token: c.token }),
  ));
  const winner = await assertSingleProject(rq, results);
  const loser = [prop._id, second.id].find((id) => id !== winner.proposal);
  await request(`/proposals/${loser}/accept`, { method: 'POST', token: c.token }, 409);
});

test('a stale proposal releases the claimed request', async () => {
  const { c, p, rq, prop } = await creatorProposal('Stale');
  const original = Proposal.findOneAndUpdate;
  // Deterministically interleave a real proposal state change between the
  // request claim and conditional proposal write.
  Proposal.findOneAndUpdate = async function (filter, update, options) {
    if (String(filter._id) === prop._id) {
      await Proposal.updateOne({ _id: prop._id }, { $set: { status: 'declined' } });
    }
    return original.call(this, filter, update, options);
  };
  try {
    await request(`/proposals/${prop._id}/accept`, { method: 'POST', token: c.token }, 409);
  } finally {
    Proposal.findOneAndUpdate = original;
  }
  assert.equal(await Project.countDocuments({ request: rq._id }), 0);
  assert.equal((await CollaborationRequest.findById(rq._id)).status, 'proposal_sent');
  assert.equal((await Proposal.findById(prop._id)).status, 'declined');
  const replacement = await request(`/requests/${rq._id}/proposals`, {
    method: 'POST', token: p.token, body: { price: 350 },
  }, 201);
  await request(`/proposals/${replacement._id}/accept`, { method: 'POST', token: c.token }, 201);
  assert.equal(await Project.countDocuments({ request: rq._id }), 1);
});

test('concurrent agency owner approval creates one project', async () => {
  const owner = await join('RaceAgency', 'agency');
  const manager = await join('RaceManager', 'manager');
  const provider = await join('RaceAgencyProvider', 'provider');
  const outsider = await join('RaceOtherAgency', 'agency');
  const agency = await request('/agency', {
    method: 'POST', token: owner.token, body: { name: 'Race approval agency' },
  }, 201);
  // Seed an already submitted manager proposal to test the approval race independently
  // of provider submission for manager requests.
  const rq = await CollaborationRequest.create({
    requester: manager.user.id, requesterRole: 'manager', agency: agency._id,
    provider: provider.user.id, title: 'Agency commission',
    brief: 'Create one agency project', status: 'pending_owner_approval',
  });
  const prop = await Proposal.create({
    request: rq._id, creator: manager.user.id, provider: provider.user.id,
    price: 450, status: 'pending_owner_approval',
  });
  const path = `/proposals/${prop.id}/owner-approve`;
  await request(path, { method: 'POST', token: outsider.token }, 403);
  const approve = () => s.call(path, { method: 'POST', token: owner.token });
  const winner = await assertSingleProject(rq, await Promise.all([approve(), approve()]));
  assert.equal(winner.agency, agency._id);
  assert.equal(winner.requester, manager.user.id);
  assert.equal(winner.budget, 450);
  const approved = await Proposal.findById(prop.id);
  assert.equal(String(approved.ownerApprovalBy), owner.user.id);
  assert.ok(approved.ownerApprovalAt instanceof Date);
  await request(path, { method: 'POST', token: owner.token }, 409);
});
