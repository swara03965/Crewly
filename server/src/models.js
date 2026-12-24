import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// Store stable machine values in MongoDB; human-readable labels belong in the UI.
export const ROLES = ['creator', 'manager', 'provider', 'agency', 'admin'];

export const User = model(
  'User',
  new Schema(
    {
      email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
      },
      googleId: { type: String, unique: true, sparse: true, select: false },
      passwordHash: { type: String, required: true, select: false },
      name: { type: String, required: true, trim: true, maxlength: 80 },
      role: { type: String, enum: ROLES, required: true },
      status: {
        type: String,
        enum: ['active', 'suspended'],
        default: 'active',
      },
      notificationPrefs: {
        messages: { type: Boolean, default: true },
        projects: { type: Boolean, default: true },
        invoices: { type: Boolean, default: true },
      },
      isDemo: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);

export const ProviderProfile = model(
  'ProviderProfile',
  new Schema(
    {
      user: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true,
      },
      headline: { type: String, maxlength: 120, default: '' },
      bio: { type: String, maxlength: 2000, default: '' },
      services: [
        {
          type: String,
          enum: [
            'social-media',
            'video-editing',
            'thumbnails',
            'talent-management',
            'brand-deals',
            'agency',
          ],
        },
      ],
      niches: [String],
      platforms: [String],
      skills: [{ type: String, maxlength: 40 }],
      languages: [{ type: String, maxlength: 40 }],
      location: { type: String, maxlength: 80, default: '' },
      responseTime: { type: String, maxlength: 40, default: '' },
      rateType: {
        type: String,
        enum: ['per-project', 'per-video', 'per-month', 'per-thumbnail'],
        default: 'per-project',
      },
      portfolioLinks: [
        {
          label: { type: String, maxlength: 60 },
          url: { type: String, maxlength: 300 },
        },
      ],
      priceMin: { type: Number, min: 0, default: 0 },
      priceMax: { type: Number, min: 0, default: 0 },
      experienceYears: { type: Number, min: 0, max: 60, default: 0 },
      availability: {
        type: String,
        enum: ['available', 'limited', 'unavailable'],
        default: 'available',
      },
      ratingAvg: { type: Number, default: 0 },
      ratingCount: { type: Number, default: 0 },
      verified: { type: Boolean, default: false }, // admin-only field
      published: { type: Boolean, default: true },
      isDemo: { type: Boolean, default: false },
    },
    { timestamps: true },
  )
    .index({ headline: 'text', bio: 'text' })
    .index({ services: 1, availability: 1, ratingAvg: -1 }),
);

const ref = (m, extra = {}) => ({
  type: Schema.Types.ObjectId,
  ref: m,
  required: true,
  ...extra,
});

export const ServiceListing = model(
  'ServiceListing',
  new Schema(
    {
      provider: ref('User', { index: true }),
      title: { type: String, required: true, maxlength: 120 },
      category: { type: String, required: true, maxlength: 40 },
      description: { type: String, maxlength: 2000, default: '' },
      deliverables: [{ type: String, maxlength: 120 }],
      price: { type: Number, required: true, min: 0 },
      deliveryDays: { type: Number, min: 1, max: 365, default: 7 },
      active: { type: Boolean, default: true },
    },
    { timestamps: true },
  ),
);

export const CollaborationRequest = model(
  'CollaborationRequest',
  new Schema(
    {
      creator: ref('User', { index: true, required: false }),
      provider: ref('User', { index: true }),
      // Optional for legacy requests created before requester metadata existed.
      requester: ref('User', { index: true, required: false }),
      requesterRole: {
        type: String,
        enum: ['creator', 'manager'],
        default: 'creator',
      },
      agency: ref('Agency', { index: true, required: false }),
      client: ref('AgencyClient', { index: true, required: false }),
      title: { type: String, required: true, maxlength: 120 },
      brief: { type: String, required: true, maxlength: 4000 },
      budget: { type: Number, min: 0, default: 0 },
      deadline: Date,
      status: {
        type: String,
        // Legacy values remain valid so existing records are not rewritten.
        enum: [
          'pending',
          'proposal_sent',
          'pending_owner_approval',
          'requested',
          'proposed',
          'accepted',
          'in_progress',
          'submitted',
          'completed',
          'revision_requested',
          'rejected',
          'declined',
          'cancelled',
        ],
        default: 'pending',
      },
    },
    { timestamps: true },
  ),
);

export const Proposal = model(
  'Proposal',
  new Schema(
    {
      request: ref('CollaborationRequest', { index: true }),
      // Legacy proposals are creator requests. Manager requests have no creator.
      creator: ref('User', {
        required() { return this.requesterRole !== 'manager'; },
      }),
      requester: ref('User', {
        required() { return this.requesterRole === 'manager'; },
      }),
      requesterRole: {
        type: String,
        enum: ['creator', 'manager'],
        default: 'creator',
      },
      provider: ref('User'),
      price: { type: Number, required: true, min: 0 },
      deliveryDays: { type: Number, min: 1, max: 365, default: 7 },
      message: { type: String, maxlength: 3000, default: '' },
      status: {
        type: String,
        enum: [
          'submitted',
          'pending_owner_approval',
          'accepted',
          'declined',
          'rejected',
          'changes_requested',
        ],
        default: 'submitted',
      },
      ownerApprovalBy: ref('User', { required: false }),
      ownerApprovalAt: Date,
    },
    { timestamps: true },
  ),
);

const task = new Schema(
  {
    title: { type: String, required: true, maxlength: 140 },
    assignee: { type: Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, enum: ['todo', 'doing', 'done'], default: 'todo' },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    dueDate: Date,
  },
  { timestamps: true },
);

export const Project = model(
  'Project',
  new Schema(
    {
      creator: ref('User', { index: true, required: false }),
      provider: ref('User', { index: true }),
      requester: ref('User', { index: true, required: false }),
      requesterRole: { type: String, enum: ['creator', 'manager'], default: 'creator' },
      agency: ref('Agency', { index: true, required: false }),
      client: ref('AgencyClient', { index: true, required: false }),
      request: ref('CollaborationRequest'),
      proposal: ref('Proposal'),
      title: { type: String, required: true },
      budget: { type: Number, required: true }, // set from the accepted proposal only
      status: {
        type: String,
        // Legacy values remain valid so existing projects continue to load.
        enum: [
          'active',
          'in_review',
          'requested',
          'proposed',
          'accepted',
          'in_progress',
          'submitted',
          'completed',
          'revision_requested',
          'rejected',
          'cancelled',
        ],
        default: 'active',
      },
      tasks: [task],
    },
    { timestamps: true },
  ),
);

export const Conversation = model(
  'Conversation',
  new Schema(
    {
      pair: { type: String, required: true, unique: true }, // sorted "idA:idB" so each pair has exactly one thread
      participants: [ref('User')],
      lastMessageAt: { type: Date, default: Date.now },
    },
    { timestamps: true },
  ).index({ participants: 1 }),
);

export const Message = model(
  'Message',
  new Schema(
    {
      conversation: ref('Conversation', { index: true }),
      sender: ref('User'),
      body: { type: String, required: true, maxlength: 4000, trim: true },
      readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    },
    { timestamps: true },
  ),
);

export const Notification = model(
  'Notification',
  new Schema(
    {
      user: ref('User', { index: true }),
      type: { type: String, required: true },
      text: { type: String, required: true, maxlength: 300 },
      link: { type: String, default: '' },
      read: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);

export const CONTENT_STATUSES = [
  'Idea',
  'In Progress',
  'In Review',
  'Approved',
  'Scheduled',
  'Published',
];

export const ContentItem = model(
  'ContentItem',
  new Schema(
    {
      owner: ref('User', { index: true }),
      assignee: { type: Schema.Types.ObjectId, ref: 'User', index: true },
      project: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
      title: { type: String, required: true, maxlength: 140 },
      contentType: { type: String, maxlength: 40, default: 'video' },
      platform: { type: String, maxlength: 40, default: '' },
      caption: { type: String, maxlength: 2200, default: '' },
      notes: { type: String, maxlength: 2000, default: '' },
      assetRefs: [{ type: String, maxlength: 300 }],
      dueDate: { type: Date, required: true, index: true },
      status: { type: String, enum: CONTENT_STATUSES, default: 'Idea' },
    },
    { timestamps: true },
  ), // "Published" is a manual label only; nothing is posted to any network
);

export const Review = model(
  'Review',
  new Schema(
    {
      project: ref('Project'),
      reviewer: ref('User'),
      reviewee: ref('User', { index: true }),
      rating: { type: Number, required: true, min: 1, max: 5 },
      comment: { type: String, maxlength: 2000, default: '' },
    },
    { timestamps: true },
  ).index({ project: 1, reviewer: 1 }, { unique: true }), // one review per person per project
);

export const Report = model(
  'Report',
  new Schema(
    {
      reporter: ref('User', { index: true }),
      targetType: {
        type: String,
        enum: ['provider', 'review'],
        required: true,
      },
      targetId: { type: Schema.Types.ObjectId, required: true },
      reason: {
        type: String,
        enum: ['spam', 'fake', 'abuse', 'other'],
        required: true,
      },
      details: { type: String, maxlength: 1000, default: '' },
      status: {
        type: String,
        enum: ['open', 'resolved', 'dismissed'],
        default: 'open',
        index: true,
      },
      note: { type: String, maxlength: 1000, default: '' },
      resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: true },
  ),
);

export const AuditLog = model(
  'AuditLog',
  new Schema(
    {
      actor: ref('User'),
      action: { type: String, required: true },
      targetType: String,
      targetId: String,
      meta: Schema.Types.Mixed,
    },
    { timestamps: { createdAt: true, updatedAt: false } },
  ),
);

export const PasswordReset = model(
  'PasswordReset',
  new Schema({
    user: ref('User', { index: true }),
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    }, // TTL cleanup
  }),
);

export const ContactMessage = model(
  'ContactMessage',
  new Schema(
    {
      name: { type: String, required: true, maxlength: 80 },
      email: { type: String, required: true, maxlength: 200 },
      message: { type: String, required: true, maxlength: 3000 },
    },
    { timestamps: true },
  ),
);

export const Asset = model(
  'Asset',
  new Schema(
    {
      project: ref('Project', { index: true }),
      uploader: ref('User'),
      kind: { type: String, enum: ['reference', 'deliverable'], required: true },
      originalName: { type: String, required: true, maxlength: 120 },
      mime: { type: String, required: true },
      size: { type: Number, required: true },
      storageKey: { type: String, required: true },
      // server-generated; never derived from the client filename
      status: {
        type: String,
        enum: ['submitted', 'approved', 'revision_requested'],
        default: 'submitted',
      },
      feedback: { type: String, maxlength: 2000, default: '' },
    },
    { timestamps: true },
  ),
);

export const PaymentRecord = model(
  'PaymentRecord',
  new Schema(
    {
      project: ref('Project', { unique: true }),
      creator: ref('User', { index: true }),
      provider: ref('User', { index: true }),
      amount: { type: Number, required: true, min: 0 }, // copied from project.budget on the server
      invoiceNumber: { type: String, required: true, unique: true },
      status: {
        type: String,
        enum: ['invoiced', 'paid_demo'],
        default: 'invoiced',
      },
      mode: { type: String, enum: ['demo'], default: 'demo' },
      paidAt: Date,
    },
    { timestamps: true },
  ),
);

export const Agency = model(
  'Agency',
  new Schema(
    {
      owner: ref('User', { unique: true }),
      name: { type: String, required: true, maxlength: 100 },
      description: { type: String, maxlength: 1000, default: '' },
    },
    { timestamps: true },
  ),
);

export const AgencyMembership = model(
  'AgencyMembership',
  new Schema(
    {
      agency: ref('Agency', { index: true }),
      user: ref('User', { index: true }),
      status: {
        type: String,
        enum: ['invited', 'active'],
        default: 'invited',
      },
      memberRole: {
        type: String,
        enum: ['creator', 'manager'],
        default: 'creator',
      },
    },
    { timestamps: true },
  ).index({ agency: 1, user: 1 }, { unique: true }),
);

export const AgencyInvitation = model(
  'AgencyInvitation',
  new Schema(
    {
      agency: ref('Agency', { index: true }),
      email: { type: String, required: true, lowercase: true, trim: true },
      role: { type: String, enum: ['creator', 'manager'], required: true },
      tokenHash: { type: String, required: true, unique: true },
      invitedBy: ref('User'),
      expiresAt: { type: Date, required: true, index: true },
      acceptedAt: Date,
    },
    { timestamps: true },
  ).index({ agency: 1, email: 1, acceptedAt: 1 }),
);

export const AgencyClient = model(
  'AgencyClient',
  new Schema(
    {
      agency: ref('Agency', { index: true }),
      name: { type: String, required: true, maxlength: 100 },
      contactEmail: { type: String, maxlength: 200, default: '' },
      notes: { type: String, maxlength: 2000, default: '' },
      assignedTo: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    },
    { timestamps: true },
  ),
);

export const AgencyDeliverable = model(
  'AgencyDeliverable',
  new Schema(
    {
      agency: ref('Agency', { index: true }),
      client: ref('AgencyClient', { index: true }),
      title: { type: String, required: true, maxlength: 140 },
      assignee: { type: Schema.Types.ObjectId, ref: 'User', index: true },
      dueDate: Date,
      status: { type: String, enum: ['todo', 'doing', 'done'], default: 'todo' },
    },
    { timestamps: true },
  ),
);

export const CreatorProfile = model(
  'CreatorProfile',
  new Schema(
    {
      user: ref('User', { unique: true }),
      avatarUrl: { type: String, maxlength: 500, default: '' },
      bio: { type: String, maxlength: 2000, default: '' },
      niche: { type: String, maxlength: 80, default: '' },
      location: { type: String, maxlength: 80, default: '' },
      platforms: [{ type: String, maxlength: 40 }],
      audienceSize: { type: Number, min: 0, default: 0 },
      contentGoals: { type: String, maxlength: 1000, default: '' },
      budget: { type: Number, min: 0, default: 0 },
      skills: [{ type: String, maxlength: 40 }],
      services: [{ type: String, maxlength: 60 }],
      pricing: { type: String, maxlength: 500, default: '' },
      availability: { type: String, maxlength: 40, default: 'available' },
      portfolio: [
        {
          title: { type: String, maxlength: 100 },
          url: { type: String, maxlength: 500 },
        },
      ],
    },
    { timestamps: true },
  ),
);
