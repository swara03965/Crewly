// Real marketplace seed data across all 6 service categories with INR pricing.
// Idempotent: preserves any existing non-seeded user accounts and cleans up legacy isDemo placeholders.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  User,
  ProviderProfile,
  CreatorProfile,
  ServiceListing,
  CollaborationRequest,
  Proposal,
  Project,
  Review,
  PaymentRecord,
  Conversation,
  Message,
  ContentItem,
  Notification,
  Agency,
  AgencyMembership,
  AgencyClient,
  AgencyDeliverable,
} from './models.js';

const SEED_PW = process.env.SEED_PASSWORD || 'Crewly@2026!';

await mongoose.connect(process.env.MONGODB_URI);

const pwHash = await bcrypt.hash(SEED_PW, 12);

async function ensureUser({ name, email, role }) {
  const normalized = email.toLowerCase();
  let u = await User.findOne({ email: normalized });
  if (!u) {
    u = await User.create({ name, email: normalized, role, passwordHash: pwHash, isDemo: false, status: 'active' });
  } else {
    u.name = name;
    u.role = role;
    u.isDemo = false;
    u.status = 'active';
    await u.save();
  }
  return u;
}

async function ensureDemoUser({ name, email, role }) {
  const normalized = email.toLowerCase();
  const u = await User.findOneAndUpdate(
    { email: normalized },
    {
      $set: { name, email: normalized, role, isDemo: true, status: 'active' },
      $setOnInsert: { passwordHash: await bcrypt.hash(process.env.DEMO_PASSWORD || SEED_PW, 12) },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return u;
}

const PROVIDERS = [
  {
    name: 'Aarav Mehta',
    email: 'aarav@crewly.in',
    headline: 'YouTube Retention Editor & Reels Cut Specialist',
    bio: '5+ years editing documentary-style YouTube essays, tech reviews, and high-retention Instagram Reels for creators across India. Focused on pacing, sound design, custom motion callouts, and hook optimization in the first 30 seconds.',
    services: ['video-editing', 'thumbnails'],
    niches: ['Tech & Gadgets', 'Finance', 'Education', 'Podcasts'],
    platforms: ['YouTube', 'YouTube Shorts', 'Instagram Reels'],
    skills: ['Premiere Pro', 'After Effects', 'DaVinci Resolve', 'Sound Design'],
    languages: ['English', 'Hindi'],
    location: 'Mumbai, India',
    responseTime: 'Within 4 hours',
    rateType: 'per-video',
    portfolioLinks: [
      { label: '2026 Retention Reel', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      { label: 'Editing Breakdowns', url: 'https://www.behance.net' },
    ],
    priceMin: 4000,
    priceMax: 18000,
    experienceYears: 5,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'Long-Form YouTube Retention Edit (10-15 min)',
        category: 'video-editing',
        description: 'Story-driven edit with custom B-roll, SFX risers, color grade, motion text, and 2 revision rounds.',
        deliverables: ['4K MP4 master export', 'Animated lower thirds & chapters', 'Custom sound design & color pass', '2 rounds of frame-accurate revisions'],
        price: 7500,
        deliveryDays: 3,
      },
      {
        title: '5x Viral Shorts & Instagram Reels Bundle',
        category: 'video-editing',
        description: 'Vertical 9:16 cuts repurposed from long videos or raw clips with dynamic captions and hook variants.',
        deliverables: ['5 vertical 9:16 exports', 'Burned-in Hinglish/English captions', '2 hook A/B intros'],
        price: 4500,
        deliveryDays: 4,
      },
    ],
  },
  {
    name: 'Rohan Kulkarni',
    email: 'rohan@crewly.in',
    headline: 'Gaming, Esports & Multi-Cam Podcast Editor',
    bio: 'Fast-turnaround editor specializing in gaming commentary, Valorant/BGMI highlights, and multi-cam creator podcasts. Clean audio mastering, synced camera switches, and meme-paced storytelling without clutter.',
    services: ['video-editing'],
    niches: ['Gaming & Esports', 'Podcasts', 'Comedy', 'Entertainment'],
    platforms: ['YouTube', 'Twitch', 'Instagram Reels'],
    skills: ['Premiere Pro', 'Adobe Audition', 'CapCut Pro', 'Motion Graphics'],
    languages: ['English', 'Hindi', 'Marathi'],
    location: 'Pune, India',
    responseTime: 'Same day',
    rateType: 'per-video',
    portfolioLinks: [{ label: 'Gaming & Podcast Cuts', url: 'https://www.youtube.com' }],
    priceMin: 2500,
    priceMax: 12000,
    experienceYears: 4,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'Multi-Cam Video Podcast Episode + 4 Clips',
        category: 'video-editing',
        description: 'Full 45-60 min episode switching, loudness normalization (-14 LUFS), and 4 vertical highlight clips.',
        deliverables: ['Full episode video & audio master', '4 Reels/Shorts highlight cuts', 'Intro/outro branding sync'],
        price: 8500,
        deliveryDays: 4,
      },
      {
        title: 'Fast-Paced Gaming Commentary Edit',
        category: 'video-editing',
        description: 'Punchy pacing, subtitles, SFX, and reaction zooms for 8-12 min gaming uploads.',
        deliverables: ['1080p/4K 60fps export', 'Subtitled key moments', '1 revision cycle'],
        price: 3200,
        deliveryDays: 2,
      },
    ],
  },
  {
    name: 'Ananya Iyer',
    email: 'ananya@crewly.in',
    headline: 'High-CTR YouTube Thumbnail Designer & Packaging Strategist',
    bio: 'Helped 40+ Indian tech, finance, and educational channels boost average CTR from 4.2% to 8.5%+. Every thumbnail starts with title-concept pairing, visual hierarchy, and mobile-first readability.',
    services: ['thumbnails'],
    niches: ['Tech & Gadgets', 'Personal Finance', 'EdTech', 'Startups'],
    platforms: ['YouTube', 'YouTube Shorts'],
    skills: ['Adobe Photoshop', 'Figma', 'Blender 3D', 'CTR Testing'],
    languages: ['English', 'Hindi', 'Tamil'],
    location: 'Bengaluru, India',
    responseTime: 'Within 3 hours',
    rateType: 'per-thumbnail',
    portfolioLinks: [{ label: 'CTR Case Studies', url: 'https://www.behance.net' }],
    priceMin: 1200,
    priceMax: 5500,
    experienceYears: 4,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'YouTube Thumbnail + 2 A/B Test Variants',
        category: 'thumbnails',
        description: 'Two distinct visual concepts built around your video title so you can run YouTube Test & Compare.',
        deliverables: ['2 high-res 1280x720 PNGs', 'Editable PSD/Figma source', 'Title alignment feedback'],
        price: 2200,
        deliveryDays: 2,
      },
      {
        title: 'Monthly 12-Thumbnail Channel Retainer',
        category: 'thumbnails',
        description: 'Consistent visual identity and priority 24-hour turnaround for 3 uploads per week.',
        deliverables: ['12 custom thumbnails/month', 'A/B variants for flagship videos', 'Weekly CTR audit'],
        price: 14500,
        deliveryDays: 30,
      },
    ],
  },
  {
    name: 'Kabir Sharma',
    email: 'kabir@crewly.in',
    headline: 'Social Media Growth Manager & Content Calendar Strategist',
    bio: 'Full-stack social media operator managing Instagram Reels, YouTube Community, and short-form distribution for lifestyle, fitness, and D2C founder creators. From scripting hooks to tracking retention cohorts.',
    services: ['social-media'],
    niches: ['Lifestyle & Vlogs', 'Fitness', 'D2C Brands', 'Travel'],
    platforms: ['Instagram', 'YouTube', 'YouTube Shorts', 'X (Twitter)'],
    skills: ['Content Strategy', 'Copywriting', 'Meta Business Suite', 'Notion'],
    languages: ['English', 'Hindi', 'Punjabi'],
    location: 'New Delhi, India',
    responseTime: 'Within 6 hours',
    rateType: 'per-month',
    portfolioLinks: [{ label: 'Growth Playbooks', url: 'https://www.notion.so' }],
    priceMin: 18000,
    priceMax: 45000,
    experienceYears: 5,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'Instagram & Shorts Monthly Growth Management',
        category: 'social-media',
        description: '20 content pieces planned per month: hook scripts, captions, hashtag clusters, community replies, and monthly analytics.',
        deliverables: ['30-day content calendar', '20 hook & caption scripts', 'Weekly performance scorecard'],
        price: 24000,
        deliveryDays: 30,
      },
      {
        title: '30-Day Content Calendar & Hook Sprint',
        category: 'social-media',
        description: 'Complete channel audit plus 30 tailored content angles, titles, and posting cadence.',
        deliverables: ['Competitor & retention audit', '30 scripted post briefs', '1-on-1 kickoff call'],
        price: 12500,
        deliveryDays: 5,
      },
    ],
  },
  {
    name: 'Devika Menon',
    email: 'devika@crewly.in',
    headline: 'LinkedIn, X & B2B Creator Social Media Manager',
    bio: 'Turn founder insights and podcast clips into high-authority LinkedIn carousels, X threads, and daily organic demand for SaaS, fintech, and AI educators.',
    services: ['social-media', 'brand-deals'],
    niches: ['Startups & SaaS', 'AI & Tech', 'Personal Finance', 'Career'],
    platforms: ['LinkedIn', 'X (Twitter)', 'Instagram'],
    skills: ['Ghostwriting', 'LinkedIn Carousels', 'Figma', 'Analytics'],
    languages: ['English', 'Hindi', 'Malayalam'],
    location: 'Hyderabad, India',
    responseTime: 'Same day',
    rateType: 'per-month',
    portfolioLinks: [{ label: 'B2B Creator Samples', url: 'https://www.linkedin.com' }],
    priceMin: 15000,
    priceMax: 38000,
    experienceYears: 3,
    availability: 'limited',
    verified: true,
    listings: [
      {
        title: 'Founder LinkedIn & X Ghostwriting (16 Posts/mo)',
        category: 'social-media',
        description: 'Weekly 30-min interview call converted into 12 LinkedIn posts/carousels and 4 X threads.',
        deliverables: ['16 written posts & carousel decks', 'Comment engagement checklist', 'Monthly reach report'],
        price: 20000,
        deliveryDays: 30,
      },
    ],
  },
  {
    name: 'Meera Nair',
    email: 'meera@crewly.in',
    headline: 'Dedicated Creator Talent Manager & Operations Lead',
    bio: 'Managing day-to-day creator operations for mid-to-large Indian creators (100K-1M+). I handle production pipelines, editor/designer coordination, deliverable QA, brand inbox triage, and release calendars so creators focus purely on filming.',
    services: ['talent-management', 'brand-deals'],
    niches: ['Lifestyle & Vlogs', 'Beauty & Fashion', 'Podcasts', 'Education'],
    platforms: ['YouTube', 'Instagram', 'Spotify'],
    skills: ['Talent Operations', 'Contract Review', 'Asana & Notion', 'Campaign QA'],
    languages: ['English', 'Hindi', 'Malayalam'],
    location: 'Mumbai, India',
    responseTime: 'Within 2 hours',
    rateType: 'per-month',
    portfolioLinks: [{ label: 'Creator Roster Overview', url: 'https://www.linkedin.com' }],
    priceMin: 25000,
    priceMax: 75000,
    experienceYears: 6,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'End-to-End Creator Talent Management (Monthly)',
        category: 'talent-management',
        description: 'Full back-office management: crew coordination, sponsor brief vetting, deliverable scheduling, and invoice follow-ups.',
        deliverables: ['Weekly sprint & upload management', 'Brand email & contract coordination', 'Dedicated ops tracker'],
        price: 35000,
        deliveryDays: 30,
      },
      {
        title: 'Creator Ops & Production Workflow Setup',
        category: 'talent-management',
        description: 'One-time 7-day setup of your content calendar, brief templates, asset approval stages, and team SOPs.',
        deliverables: ['Production SOP playbook', 'Reusable brief & invoice templates', 'Crew onboarding checklist'],
        price: 18000,
        deliveryDays: 7,
      },
    ],
  },
  {
    name: 'Vikramaditya Rao',
    email: 'vikram@crewly.in',
    headline: 'Brand Partnerships & Sponsorship Deal Closer (INR Campaigns)',
    bio: '7 years closing integrated YouTube and Instagram brand sponsorships with Indian D2C, FinTech, SaaS, and consumer electronics brands. Structured rate cards, deliverable pricing, usage-rights clauses, and timely payment milestones.',
    services: ['brand-deals', 'talent-management'],
    niches: ['Tech & Gadgets', 'Finance & Investing', 'Auto', 'Productivity'],
    platforms: ['YouTube', 'Instagram', 'LinkedIn'],
    skills: ['Rate Card Pricing', 'Brand Outreach', 'Media Kits', 'Deal Negotiation'],
    languages: ['English', 'Hindi'],
    location: 'Gurugram, India',
    responseTime: 'Within 4 hours',
    rateType: 'per-project',
    portfolioLinks: [{ label: 'Sample Media Kit Structure', url: 'https://www.notion.so' }],
    priceMin: 9500,
    priceMax: 65000,
    experienceYears: 7,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'Custom Brand Media Kit & INR Rate Card Overhaul',
        category: 'brand-deals',
        description: 'Conversion-ready PDF media kit with audience demographics, past campaign benchmarks, and tiered INR integration pricing.',
        deliverables: ['Custom designed 6-page media kit', 'Dedicated/integrated/Reels rate card', '3 outreach email templates'],
        price: 9500,
        deliveryDays: 4,
      },
      {
        title: 'Outbound Brand Sponsorship Campaign Retainer',
        category: 'brand-deals',
        description: 'Targeted outreach to 50+ aligned Indian & global marketing teams, pitch follow-ups, and contract term negotiation.',
        deliverables: ['50 curated brand pitches', 'Live pipeline tracker', 'Term sheet & deliverable negotiation'],
        price: 28000,
        deliveryDays: 30,
      },
    ],
  },
  {
    name: 'Studio Kinetix (Nisha Kapoor)',
    email: 'nisha@crewly.in',
    headline: 'Full-Service Creator Agency — Editing, Thumbnails & Social Pod',
    bio: 'Bengaluru-based creative production agency built for scaling YouTube channels, brand-led podcasts, and D2C creator programs. Get a dedicated producer, video editor, thumbnail artist, and social strategist under one roof.',
    services: ['agency', 'video-editing', 'thumbnails', 'social-media'],
    niches: ['Tech & Gadgets', 'Startups', 'Finance', 'D2C Brands'],
    platforms: ['YouTube', 'Instagram Reels', 'LinkedIn', 'YouTube Shorts'],
    skills: ['Dedicated Pod', 'DaVinci Resolve', 'Figma', 'Channel Management'],
    languages: ['English', 'Hindi', 'Kannada'],
    location: 'Bengaluru, India',
    responseTime: 'Within 4 hours',
    rateType: 'per-month',
    portfolioLinks: [{ label: 'Studio Kinetix Showcase', url: 'https://www.behance.net' }],
    priceMin: 45000,
    priceMax: 150000,
    experienceYears: 8,
    availability: 'available',
    verified: true,
    listings: [
      {
        title: 'Complete YouTube Channel Pod (8 Long + 16 Shorts)',
        category: 'agency',
        description: 'All-in-one monthly production pod: 8 long-form edits, 16 vertical Shorts/Reels, 10 thumbnails with A/B variants, and calendar ops.',
        deliverables: ['8 long-form 4K edits', '16 Shorts/Reels with captions', '10 thumbnails + A/B variants', 'Dedicated producer & weekly review'],
        price: 75000,
        deliveryDays: 30,
      },
      {
        title: 'Launchpad Podcast Production & Distribution Pack',
        category: 'agency',
        description: '4 multi-cam episodes edited, packaged with thumbnails, audiograms, and 12 short clips ready for release.',
        deliverables: ['4 full episode edits', '4 YouTube thumbnails', '12 social clips + post copy'],
        price: 48000,
        deliveryDays: 14,
      },
    ],
  },
];

const providerUsers = {};
const providerProfiles = {};

for (const p of PROVIDERS) {
  const u = await ensureUser({ name: p.name, email: p.email, role: 'provider' });
  providerUsers[p.email] = u;
  const profile = await ProviderProfile.findOneAndUpdate(
    { user: u._id },
    {
      $set: {
        user: u._id,
        headline: p.headline,
        bio: p.bio,
        services: p.services,
        niches: p.niches,
        platforms: p.platforms,
        skills: p.skills,
        languages: p.languages,
        location: p.location,
        responseTime: p.responseTime,
        rateType: p.rateType,
        portfolioLinks: p.portfolioLinks,
        priceMin: p.priceMin,
        priceMax: p.priceMax,
        experienceYears: p.experienceYears,
        availability: p.availability,
        verified: p.verified,
        published: true,
        isDemo: false,
      },
    },
    { new: true, upsert: true, runValidators: true },
  );
  providerProfiles[p.email] = profile;

  await ServiceListing.deleteMany({ provider: u._id });
  for (const l of p.listings) {
    await ServiceListing.create({ ...l, provider: u._id, active: true });
  }
}

// Creators with full profiles
const CREATORS = [
  {
    name: 'Siddharth Verma',
    email: 'siddharth@creator.in',
    bio: 'Tech & AI educator running TechWithSid (320K+ subscribers on YouTube). Publishing 2 deep-dive reviews and 5 Shorts every week.',
    niche: 'Tech & AI',
    location: 'Bengaluru, India',
    platforms: ['YouTube', 'Instagram Reels', 'X (Twitter)'],
    audienceSize: 320000,
    contentGoals: 'Scale weekly long-form output to 3 videos/week while improving average view duration above 55% and securing quarterly fintech/SaaS sponsors.',
    budget: 25000,
  },
  {
    name: 'Priya Deshmukh',
    email: 'priya@creator.in',
    bio: 'Personal finance & career creator behind RupeeWise Priya (185K combined followers across Instagram and YouTube).',
    niche: 'Personal Finance',
    location: 'Mumbai, India',
    platforms: ['Instagram', 'YouTube', 'LinkedIn'],
    audienceSize: 185000,
    contentGoals: 'Build a consistent Reels + newsletter flywheel and close high-trust BFSI brand partnerships in INR.',
    budget: 35000,
  },
];

const creatorUsers = {};
for (const c of CREATORS) {
  const u = await ensureUser({ name: c.name, email: c.email, role: 'creator' });
  creatorUsers[c.email] = u;
  await CreatorProfile.findOneAndUpdate(
    { user: u._id },
    {
      $set: {
        user: u._id,
        bio: c.bio,
        niche: c.niche,
        location: c.location,
        platforms: c.platforms,
        audienceSize: c.audienceSize,
        contentGoals: c.contentGoals,
        budget: c.budget,
      },
    },
    { new: true, upsert: true, runValidators: true },
  );
}

// Agency workspace account
const agencyOwner = await ensureUser({ name: 'Kinetix Collective', email: 'agency@crewly.in', role: 'agency' });
const agencyDoc = await Agency.findOneAndUpdate(
  { owner: agencyOwner._id },
  {
    $set: {
      owner: agencyOwner._id,
      name: 'Kinetix Creator Collective',
      description: 'Multi-disciplinary Indian creator agency uniting editors, thumbnail designers, and brand strategists.',
    },
  },
  { new: true, upsert: true },
);

// Active members: Aarav + Ananya; Pending invitation: Rohan
for (const [email, status] of [
  ['aarav@crewly.in', 'active'],
  ['ananya@crewly.in', 'active'],
  ['rohan@crewly.in', 'invited'],
]) {
  const memberUser = providerUsers[email];
  await AgencyMembership.findOneAndUpdate(
    { agency: agencyDoc._id, user: memberUser._id },
    { $set: { agency: agencyDoc._id, user: memberUser._id, status } },
    { new: true, upsert: true },
  );
}

const existingClients = await AgencyClient.countDocuments({ agency: agencyDoc._id });
if (existingClients === 0) {
  const cl1 = await AgencyClient.create({
    agency: agencyDoc._id,
    name: 'TechWithSid Channel',
    contactEmail: 'siddharth@creator.in',
    notes: 'Weekly flagship tech breakdown + Shorts packaging + A/B thumbnails.',
    assignedTo: [providerUsers['aarav@crewly.in']._id, providerUsers['ananya@crewly.in']._id],
  });
  const cl2 = await AgencyClient.create({
    agency: agencyDoc._id,
    name: 'VoltEnergy D2C Launch',
    contactEmail: 'brand@voltenergy.in',
    notes: 'Creator launch campaign deliverables across Reels and YouTube Shorts.',
    assignedTo: [providerUsers['ananya@crewly.in']._id],
  });
  const now = Date.now();
  await AgencyDeliverable.create([
    {
      agency: agencyDoc._id,
      client: cl1._id,
      title: 'Edit flagship M4 Laptop Review (14 min)',
      assignee: providerUsers['aarav@crewly.in']._id,
      dueDate: new Date(now + 2 * 864e5),
      status: 'doing',
    },
    {
      agency: agencyDoc._id,
      client: cl1._id,
      title: 'Deliver 3 A/B thumbnail concepts for M4 Review',
      assignee: providerUsers['ananya@crewly.in']._id,
      dueDate: new Date(now + 1 * 864e5),
      status: 'todo',
    },
    {
      agency: agencyDoc._id,
      client: cl2._id,
      title: 'Creator Launch Thumbnail Pack (4 deliverables)',
      assignee: providerUsers['ananya@crewly.in']._id,
      dueDate: new Date(now - 2 * 864e5),
      status: 'done',
    },
  ]);
}

// Three safe, repeatable product-demo accounts. Authentication still issues a
// normal server JWT; the client never receives or embeds these credentials.
const demoCreator = await ensureDemoUser({ name: 'Vedant', email: 'vedant.demo@crewly.in', role: 'creator' });
await CreatorProfile.findOneAndUpdate(
  { user: demoCreator._id },
  {
    $set: {
      avatarUrl: 'https://i.pravatar.cc/300?img=12',
      bio: 'Tech and education creator building sharp, useful stories for India’s next generation of learners.',
      niche: 'Tech & Education',
      location: 'Pune, India',
      platforms: ['YouTube', 'Instagram', 'LinkedIn'],
      audienceSize: 84200,
      contentGoals: 'Grow long-form educational video and build a consistent short-form series.',
      budget: 25000,
      skills: ['On-camera storytelling', 'Scripting', 'Community building'],
      services: ['Creator strategy', 'Brand integrations'],
      pricing: '₹15,000–₹40,000 per campaign',
      availability: 'available',
      portfolio: [
        { title: 'AI tools for students', url: 'https://www.youtube.com/' },
        { title: 'Study setup series', url: 'https://www.instagram.com/' },
      ],
    },
  },
  { new: true, upsert: true, runValidators: true },
);

const demoManager = await ensureDemoUser({ name: 'Sakshi', email: 'sakshi.demo@crewly.in', role: 'manager' });
const demoAgencyOwner = await ensureDemoUser({ name: 'Sayali', email: 'sayali.demo@crewly.in', role: 'agency' });
const demoAgency = await Agency.findOneAndUpdate(
  { owner: demoAgencyOwner._id },
  { $set: { owner: demoAgencyOwner._id, name: 'Sayali Studio', description: 'A demo agency workspace for creator campaigns, clients, and team operations.' } },
  { new: true, upsert: true },
);
await AgencyMembership.findOneAndUpdate(
  { agency: demoAgency._id, user: demoManager._id },
  { $set: { agency: demoAgency._id, user: demoManager._id, status: 'active', memberRole: 'manager' } },
  { new: true, upsert: true },
);
const demoClient = await AgencyClient.findOneAndUpdate(
  { agency: demoAgency._id, name: 'Northstar Learning' },
  { $set: { agency: demoAgency._id, name: 'Northstar Learning', contactEmail: 'hello@northstar.example', notes: 'Education launch campaign and weekly social content.', assignedTo: [demoManager._id] } },
  { new: true, upsert: true },
);
await AgencyDeliverable.findOneAndUpdate(
  { agency: demoAgency._id, client: demoClient._id, title: 'Launch campaign content plan' },
  { $set: { agency: demoAgency._id, client: demoClient._id, title: 'Launch campaign content plan', assignee: demoManager._id, dueDate: new Date(Date.now() + 5 * 864e5), status: 'doing' } },
  { new: true, upsert: true },
);

// Real sample collaborations, reviews, invoices, messages & calendar items (seeded once)
async function ensureCompletedCollab({ creator, provider, title, brief, budget, deliveryDays, rating, comment, paid = true }) {
  const exists = await CollaborationRequest.findOne({ creator: creator._id, provider: provider._id, title });
  if (exists) return;
  const rq = await CollaborationRequest.create({
    creator: creator._id,
    provider: provider._id,
    title,
    brief,
    budget,
    status: 'accepted',
  });
  const pr = await Proposal.create({
    request: rq._id,
    creator: creator._id,
    provider: provider._id,
    price: budget,
    deliveryDays,
    message: `Happy to take on "${title}". Timeline is ${deliveryDays} days including revisions.`,
    status: 'accepted',
  });
  const proj = await Project.create({
    creator: creator._id,
    provider: provider._id,
    request: rq._id,
    proposal: pr._id,
    title,
    budget,
    status: 'completed',
    tasks: [
      { title: 'Kickoff & raw files handoff', status: 'done', priority: 'high' },
      { title: 'First draft delivery & review', status: 'done', priority: 'medium' },
      { title: 'Final master export & sign-off', status: 'done', priority: 'medium' },
    ],
  });
  await Review.create({
    project: proj._id,
    reviewer: creator._id,
    reviewee: provider._id,
    rating,
    comment,
  });
  const [a] = await Review.aggregate([
    { $match: { reviewee: provider._id } },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  await ProviderProfile.updateOne(
    { user: provider._id },
    { ratingAvg: a ? Math.round(a.avg * 10) / 10 : 0, ratingCount: a ? a.n : 0 },
  );
  await PaymentRecord.create({
    project: proj._id,
    creator: creator._id,
    provider: provider._id,
    amount: budget,
    invoiceNumber: `INV-${proj._id.toString().slice(-6).toUpperCase()}`,
    status: paid ? 'paid_demo' : 'invoiced',
    mode: 'demo',
    ...(paid ? { paidAt: new Date() } : {}),
  });
}

const sid = creatorUsers['siddharth@creator.in'];
const priya = creatorUsers['priya@creator.in'];

await ensureCompletedCollab({
  creator: sid,
  provider: providerUsers['aarav@crewly.in'],
  title: 'AI Smartphones Deep Dive Edit (14 min)',
  brief: 'Full documentary-paced edit with B-roll overlays, benchmark charts, and crisp audio mix.',
  budget: 7500,
  deliveryDays: 3,
  rating: 5,
  comment: 'Aarav nailed the intro pacing—retention held at 61% at the 3-minute mark. Zero friction on revisions.',
});
await ensureCompletedCollab({
  creator: priya,
  provider: providerUsers['aarav@crewly.in'],
  title: '5x Tax-Saving Reels Repurpose Pack',
  brief: 'Convert our 25-minute Q&A stream into 5 punchy vertical Reels with bold Hinglish captions.',
  budget: 4500,
  deliveryDays: 4,
  rating: 5,
  comment: 'Super clean captions and hooks. Two of the Reels crossed 250K views organically.',
});
await ensureCompletedCollab({
  creator: sid,
  provider: providerUsers['ananya@crewly.in'],
  title: 'Thumbnails + A/B Concepts for Budget Laptop Guide',
  brief: 'Need 2 high-contrast thumbnail concepts optimized for YouTube mobile feed.',
  budget: 2200,
  deliveryDays: 2,
  rating: 5,
  comment: 'CTR jumped from 4.8% to 9.1% within 24 hours after switching to Ananya’s variant B.',
});
await ensureCompletedCollab({
  creator: priya,
  provider: providerUsers['kabir@crewly.in'],
  title: '30-Day Reels Growth Calendar & Hook Playbook',
  brief: 'Audit existing Instagram insights and map 30 days of personal finance content angles.',
  budget: 12500,
  deliveryDays: 5,
  rating: 5,
  comment: 'Structured, realistic, and deeply researched for Indian retail investors.',
});
await ensureCompletedCollab({
  creator: sid,
  provider: providerUsers['rohan@crewly.in'],
  title: 'Tech Founders Podcast Episode #18 Edit',
  brief: 'Multi-cam sync for 2 guests + 4 vertical social clips.',
  budget: 8500,
  deliveryDays: 4,
  rating: 4,
  comment: 'Audio cleanup was crystal clear and delivered right on schedule.',
});
await ensureCompletedCollab({
  creator: priya,
  provider: providerUsers['vikram@crewly.in'],
  title: 'BFSI Media Kit & INR Sponsorship Rate Card',
  brief: 'Revamp our media kit for Q4 brand outreach with structured Reels + YouTube pricing tiers.',
  budget: 9500,
  deliveryDays: 4,
  rating: 5,
  comment: 'Helped us raise our integrated video fee by 35% on our very next brand pitch.',
});
await ensureCompletedCollab({
  creator: sid,
  provider: providerUsers['meera@crewly.in'],
  title: 'Creator Ops & Production Workflow Setup',
  brief: 'Organize editor/designer handoffs and sponsor approval checklists for 3 uploads/week.',
  budget: 18000,
  deliveryDays: 7,
  rating: 5,
  comment: 'Saved me 6+ hours a week in Slack/WhatsApp chasing immediately.',
});
await ensureCompletedCollab({
  creator: priya,
  provider: providerUsers['nisha@crewly.in'],
  title: 'Podcast Launchpad Season 1 Production Pack',
  brief: '4 multi-cam episodes, thumbnails, and 12 short clips for season 1 rollout.',
  budget: 48000,
  deliveryDays: 14,
  rating: 5,
  comment: 'Having one producer handle editing, thumbnails, and clips made launch effortless.',
});

// Active ongoing project + open request so Dashboards & Messages feel alive immediately
const activeTitle = 'December Tech Gift Guide — Edit + Thumbnails';
if (!(await CollaborationRequest.exists({ creator: sid._id, provider: providerUsers['aarav@crewly.in']._id, title: activeTitle }))) {
  const rq = await CollaborationRequest.create({
    creator: sid._id,
    provider: providerUsers['aarav@crewly.in']._id,
    title: activeTitle,
    brief: '12-minute buyer guide under ₹50,000 with motion spec cards and 2 thumbnail options.',
    budget: 9500,
    deadline: new Date(Date.now() + 5 * 864e5),
    status: 'accepted',
  });
  const pr = await Proposal.create({
    request: rq._id,
    creator: sid._id,
    provider: providerUsers['aarav@crewly.in']._id,
    price: 9500,
    deliveryDays: 4,
    message: 'Locked in for 4-day delivery including spec callout graphics.',
    status: 'accepted',
  });
  const proj = await Project.create({
    creator: sid._id,
    provider: providerUsers['aarav@crewly.in']._id,
    request: rq._id,
    proposal: pr._id,
    title: activeTitle,
    budget: 9500,
    status: 'active',
    tasks: [
      { title: 'Upload A-roll & product B-roll links', status: 'done', priority: 'high' },
      { title: 'Rough cut + intro hook assembly', status: 'doing', priority: 'high' },
      { title: 'Motion price tags & final color grade', status: 'todo', priority: 'medium' },
    ],
  });
  await PaymentRecord.create({
    project: proj._id,
    creator: sid._id,
    provider: providerUsers['aarav@crewly.in']._id,
    amount: 9500,
    invoiceNumber: `INV-${proj._id.toString().slice(-6).toUpperCase()}`,
    status: 'invoiced',
    mode: 'demo',
  });

  // Conversation + messages between Siddharth and Aarav
  const pair = [sid._id.toString(), providerUsers['aarav@crewly.in']._id.toString()].sort().join(':');
  const conv = await Conversation.findOneAndUpdate(
    { pair },
    { $setOnInsert: { pair, participants: [sid._id, providerUsers['aarav@crewly.in']._id], lastMessageAt: new Date() } },
    { new: true, upsert: true },
  );
  if ((await Message.countDocuments({ conversation: conv._id })) === 0) {
    await Message.create([
      {
        conversation: conv._id,
        sender: sid._id,
        body: 'Hey Aarav! Raw footage and product spec sheet are ready for the December Gift Guide.',
        readBy: [sid._id, providerUsers['aarav@crewly.in']._id],
      },
      {
        conversation: conv._id,
        sender: providerUsers['aarav@crewly.in']._id,
        body: 'Got everything! Starting the rough cut tonight and will share v1 by tomorrow evening.',
        readBy: [providerUsers['aarav@crewly.in']._id],
      },
    ]);
  }

  // Content calendar entries for the current month
  const today = new Date();
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const dayDate = (d) => new Date(Date.UTC(y, m, Math.min(28, Math.max(1, d)), 12, 0, 0));
  if ((await ContentItem.countDocuments({ owner: sid._id })) === 0) {
    await ContentItem.create([
      {
        owner: sid._id,
        assignee: providerUsers['aarav@crewly.in']._id,
        project: proj._id,
        title: 'Best Tech Gifts Under ₹50,000',
        contentType: 'video',
        platform: 'YouTube',
        caption: 'Top 7 tested gadgets across laptops, audio, and smart accessories.',
        dueDate: dayDate(today.getUTCDate() + 2),
        status: 'In Progress',
      },
      {
        owner: sid._id,
        title: '3 AI Desk Accessories Worth ₹2,000',
        contentType: 'short',
        platform: 'Instagram Reels',
        caption: 'Quick desk setup upgrades under ₹2,000.',
        dueDate: dayDate(today.getUTCDate() + 4),
        status: 'Idea',
      },
      {
        owner: sid._id,
        title: 'M4 vs Snapdragon X Battery Test',
        contentType: 'video',
        platform: 'YouTube',
        dueDate: dayDate(Math.max(1, today.getUTCDate() - 2)),
        status: 'Published',
      },
    ]);
  }
}

// Open proposal request on Siddharth's dashboard (waiting for Creator decision)
const pendingTitle = 'Q1 FinTech Sponsor Outreach & Negotiation';
if (!(await CollaborationRequest.exists({ creator: sid._id, provider: providerUsers['vikram@crewly.in']._id, title: pendingTitle }))) {
  const rq = await CollaborationRequest.create({
    creator: sid._id,
    provider: providerUsers['vikram@crewly.in']._id,
    title: pendingTitle,
    brief: 'Looking for 2-3 long-term tech/fintech brand integrations for Q1 with minimum ₹60,000 per integration.',
    budget: 28000,
    deadline: new Date(Date.now() + 21 * 864e5),
    status: 'proposal_sent',
  });
  await Proposal.create({
    request: rq._id,
    creator: sid._id,
    provider: providerUsers['vikram@crewly.in']._id,
    price: 28000,
    deliveryDays: 30,
    message: 'I have 6 active fintech and productivity brand leads matching your 320K tech audience. Can kick off outreach immediately.',
    status: 'submitted',
  });
  await Notification.create({
    user: sid._id,
    type: 'proposal',
    text: `New proposal from Vikramaditya Rao for "${pendingTitle}"`,
    link: '/dashboard',
  });
}

// Admin ensured from .env
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  await User.updateOne(
    { email: process.env.ADMIN_EMAIL.toLowerCase() },
    {
      $setOnInsert: {
        name: 'Admin',
        role: 'admin',
        passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
        isDemo: false,
      },
    },
    { upsert: true },
  );
  console.log('Admin ensured:', process.env.ADMIN_EMAIL.toLowerCase());
}

console.log(`Seeded ${PROVIDERS.length} verified providers across all 6 categories, ${CREATORS.length} creators, 1 agency workspace, live INR collaboration data, and Creator/Manager/Agency demo accounts.`);
console.log(`Seeded account password (local dev): ${SEED_PW}`);
await mongoose.disconnect();
