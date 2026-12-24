import { Router } from 'express';
import { z } from 'zod';
import {
  User,
  CollaborationRequest,
  Conversation,
  Message,
  Notification,
} from './models.js';
import { auth, wrap, HttpError } from './mw.js';

const CAT = { message: 'messages', invoice: 'invoices' }; // everything else counts as "projects"

export const notify = async (user, type, text, link = '') => {
  try {
    const u = await User.findById(user).select('notificationPrefs');
    if (u?.notificationPrefs?.[CAT[type] || 'projects'] === false) {
      return;
    }
    await Notification.create({ user, type, text, link });
  } catch (e) {
    console.error('notify failed', e.message);
  }
};

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

async function mine(req) {
  // 404 for non-participants so thread existence isn't leaked
  const c = await Conversation.findById(oid.parse(req.params.id));
  if (!c || !c.participants.some((p) => String(p) === req.user.id)) {
    throw new HttpError(404, 'Conversation not found');
  }
  return c;
}

r.post(
  '/conversations',
  auth,
  wrap(async (req, res) => {
    const { userId } = z.object({ userId: oid }).parse(req.body);
    if (userId === req.user.id) {
      throw new HttpError(400, 'You cannot message yourself');
    }

    const other = await User.findOne({ _id: userId, status: 'active' });
    // only people who share a collaboration request may open a thread (prevents unsolicited messaging)
    const linked = await CollaborationRequest.exists({
      $or: [
        { creator: req.user.id, provider: userId },
        { creator: userId, provider: req.user.id },
        { requesterRole: 'manager', requester: req.user.id, provider: userId },
        { requesterRole: 'manager', requester: userId, provider: req.user.id },
      ],
    });
    if (!other || !linked) {
      throw new HttpError(
        403,
        'You can only message people you have a request or project with',
      );
    }

    const pair = [req.user.id, userId].sort().join(':');
    const c = await Conversation.findOneAndUpdate(
      { pair },
      { $setOnInsert: { pair, participants: [req.user.id, userId] } },
      { new: true, upsert: true },
    );

    res.json({ ok: true, data: c });
  }),
);

r.get(
  '/conversations',
  auth,
  wrap(async (req, res) => {
    const cs = await Conversation.find({ participants: req.user.id })
      .sort('-lastMessageAt')
      .limit(50)
      .populate('participants', 'name')
      .lean();

    const out = await Promise.all(
      cs.map(async (c) => ({
        _id: c._id,
        with: c.participants.find((p) => String(p._id) !== req.user.id),
        lastMessageAt: c.lastMessageAt,
        unread: await Message.countDocuments({
          conversation: c._id,
          sender: { $ne: req.user.id },
          readBy: { $ne: req.user._id },
        }),
      })),
    );

    res.json({ ok: true, data: out });
  }),
);

r.get(
  '/conversations/:id/messages',
  auth,
  wrap(async (req, res) => {
    const c = await mine(req);
    await Message.updateMany(
      {
        conversation: c._id,
        sender: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } },
    );

    res.json({
      ok: true,
      data: await Message.find({ conversation: c._id })
        .sort('createdAt')
        .limit(200)
        .select('sender body createdAt'),
    });
  }),
);

r.post(
  '/conversations/:id/messages',
  auth,
  wrap(async (req, res) => {
    const c = await mine(req);
    const { body } = z
      .object({
        body: z.string().trim().min(1).max(4000),
      })
      .parse(req.body);

    const m = await Message.create({
      conversation: c._id,
      sender: req.user._id,
      body,
      readBy: [req.user._id],
    });
    c.lastMessageAt = new Date();
    await c.save();

    const to = c.participants.find((p) => String(p) !== req.user.id);
    notify(to, 'message', `New message from ${req.user.name}`, '/messages');

    res.status(201).json({ ok: true, data: m });
  }),
);

r.get(
  '/notifications',
  auth,
  wrap(async (req, res) => {
    res.json({
      ok: true,
      data: await Notification.find({ user: req.user._id })
        .sort('-createdAt')
        .limit(50),
    });
  }),
);

r.post(
  '/notifications/read-all',
  auth,
  wrap(async (req, res) => {
    await Notification.updateMany(
      { user: req.user._id, read: false },
      { read: true },
    );
    res.json({ ok: true, data: {} });
  }),
);

export default r;
