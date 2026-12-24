// Real HTTP requests against an isolated MongoDB instance.
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Proposal, Project } from '../src/models.js';
import { start } from './http.mjs';

let mongo;
let s;
test.before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { args: ['--nounixsocket'] } });
  process.env.MONGODB_URI = mongo.getUri();
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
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
  const res = await s.call(path, options);
  assert.equal(res.status, status, `${options?.method || 'GET'} ${path}: ${res.json.error || 'unexpected response'}`);
  assert.equal(res.json.ok, status < 400);
  return res.json.data;
}

const join = (name, role) => request('/auth/signup', {
  method: 'POST',
  body: { name, email: `${name}@example.test`.toLowerCase(), password: 'longenoughpass1', role },
}, 201);

test('manager-requested proposals can be submitted and approved only by the assigned participants', async () => {
  const owner = await join('Owner', 'agency');
  const manager = await join('Manager', 'manager');
  const provider = await join('Provider', 'provider');
  const otherOwner = await join('OtherOwner', 'agency');
  const otherManager = await join('OtherManager', 'manager');
  const otherProvider = await join('OtherProvider', 'provider');
  const creator = await join('Creator', 'creator');

  const agency = await request('/agency', {
    method: 'POST', token: owner.token, body: { name: 'Example agency' },
  }, 201);
  await request('/agency', {
    method: 'POST', token: otherOwner.token, body: { name: 'Other agency' },
  }, 201);
  const invitation = await request('/agency/team/invite', {
    method: 'POST', token: owner.token, body: { email: manager.user.email, role: 'manager' },
  }, 201);
  const token = new URL(invitation.inviteUrl).searchParams.get('token');
  await request('/invitations/accept', { method: 'POST', token: manager.token, body: { token } });

  const client = await request('/agency/clients', {
    method: 'POST', token: owner.token,
    body: { name: 'Assigned client', assignedTo: [manager.user.id] },
  }, 201);
  const providerProfile = (await request('/providers?limit=50')).find(profile => profile.user._id === provider.user.id);
  assert.ok(providerProfile);

  const body = {
    title: 'Edit client video', brief: 'Edit a video for our assigned client',
    providerProfileId: providerProfile._id, clientId: client._id,
  };
  await request('/requests', { method: 'POST', token: otherManager.token, body }, 403);
  const rq = await request('/requests', { method: 'POST', token: manager.token, body }, 201);
  assert.equal(rq.requester, manager.user.id);
  assert.equal(rq.requesterRole, 'manager');
  assert.equal(rq.creator, undefined);

  await request(`/requests/${rq._id}/proposals`, {
    method: 'POST', token: otherProvider.token, body: { price: 250 },
  }, 404);
  const proposal = await request(`/requests/${rq._id}/proposals`, {
    method: 'POST', token: provider.token,
    // Participants are derived from the linked request, not the provider's input.
    body: { price: 250, requester: otherManager.user.id, creator: creator.user.id, requesterRole: 'creator' },
  }, 201);
  assert.equal(proposal.requester, manager.user.id);
  assert.equal(proposal.requesterRole, 'manager');
  assert.equal(proposal.creator, undefined);
  assert.equal(proposal.provider, provider.user.id);
  assert.equal(proposal.status, 'submitted');

  const path = `/proposals/${proposal._id}`;
  await request(`${path}/accept`, { method: 'POST', token: creator.token }, 403);
  await request(`${path}/request-owner-approval`, { method: 'POST', token: otherManager.token }, 403);
  await request(`${path}/owner-approve`, { method: 'POST', token: owner.token }, 409);
  const pending = await request(`${path}/request-owner-approval`, { method: 'POST', token: manager.token });
  assert.equal(pending.status, 'pending_owner_approval');
  await request(`${path}/owner-approve`, { method: 'POST', token: manager.token }, 403);
  await request(`${path}/owner-approve`, { method: 'POST', token: otherOwner.token }, 403);
  const project = await request(`${path}/owner-approve`, { method: 'POST', token: owner.token }, 201);

  assert.equal(project.creator, undefined);
  assert.equal(project.requester, manager.user.id);
  assert.equal(project.requesterRole, 'manager');
  assert.equal(project.provider, provider.user.id);
  assert.equal(project.agency, agency._id);
  assert.equal(project.client, client._id);
  assert.equal(project.proposal, proposal._id);
  assert.equal(project.budget, 250);
  assert.equal(project.status, 'active');
  await request(`${path}/owner-approve`, { method: 'POST', token: owner.token }, 409);
  assert.equal(await Project.countDocuments({ proposal: proposal._id }), 1);
  const current = await Proposal.findById(proposal._id);
  assert.equal(current.status, 'accepted');
  assert.equal(String(current.ownerApprovalBy), owner.user.id);
  const providerRequests = await request('/requests', { token: provider.token });
  assert.equal(providerRequests[0].status, 'accepted');
  assert.equal(providerRequests[0].requester.name, 'Manager');
  const providerProjects = await request('/projects', { token: provider.token });
  assert.equal(providerProjects[0].requester.name, 'Manager');
  assert.equal((await request('/projects', { token: manager.token }))[0]._id, project._id);
  await request(`/projects/${project._id}`, { token: otherManager.token }, 404);

  const conversation = await request('/conversations', {
    method: 'POST', token: provider.token, body: { userId: manager.user.id },
  });
  const managerConversation = await request('/conversations', {
    method: 'POST', token: manager.token, body: { userId: provider.user.id },
  });
  assert.equal(managerConversation._id, conversation._id);
  await request('/conversations', { method: 'POST', token: otherProvider.token, body: { userId: manager.user.id } }, 403);
});

test('proposal schema still requires a creator for creator requests and a requester for manager requests', async () => {
  const id = () => new mongoose.Types.ObjectId();
  const fields = { request: id(), provider: id(), price: 100 };
  await assert.rejects(new Proposal(fields).validate(), /creator.*required/i);
  await assert.rejects(new Proposal({ ...fields, requesterRole: 'manager' }).validate(), /requester.*required/i);
  // Legacy creator proposals without requester metadata remain valid.
  await new Proposal({ ...fields, creator: id() }).validate();
});

test('creator proposals retain creator ownership and can be accepted normally', async () => {
  const creator = await join('DirectCreator', 'creator');
  const provider = await join('DirectProvider', 'provider');
  const profile = (await request('/providers?limit=50')).find(p => p.user._id === provider.user.id);
  const rq = await request('/requests', {
    method: 'POST', token: creator.token,
    body: { title: 'Direct work', brief: 'A direct creator request', providerProfileId: profile._id },
  }, 201);
  const proposal = await request(`/requests/${rq._id}/proposals`, {
    method: 'POST', token: provider.token, body: { price: 125 },
  }, 201);
  assert.equal(proposal.creator, creator.user.id);
  assert.equal(proposal.requester, creator.user.id);
  assert.equal(proposal.requesterRole, 'creator');
  const project = await request(`/proposals/${proposal._id}/accept`, { method: 'POST', token: creator.token }, 201);
  assert.equal(project.creator, creator.user.id);
  assert.equal(project.requesterRole, 'creator');
  assert.equal(project.status, 'active');
});
