export const BRAND = {
  name: "CREWLY",
  tagline: "YOUR CONTENT. YOUR CREW. YOUR RULES.",
};

export const CURRENCY = {
  code: "INR",
  symbol: "₹",
  locale: "en-IN",
} as const;

export const formatINR = (amount: number | string | null | undefined) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

export const SERVICES: Record<string, string> = {
  "social-media": "Social media",
  "video-editing": "Video editing",
  thumbnails: "Thumbnails",
  "talent-management": "Talent management",
  "brand-deals": "Brand deals",
  agency: "Agency",
};

export const SERVICE_DETAILS: Record<
  string,
  { summary: string; tags: string[] }
> = {
  "video-editing": {
    summary:
      "Long-form YouTube retention edits, Reels/Shorts packs, podcasts, and motion graphics.",
    tags: ["Long-form", "Reels & Shorts", "Color & SFX"],
  },
  thumbnails: {
    summary:
      "High-CTR YouTube packaging, A/B test concepts, and channel visual identity.",
    tags: ["CTR Optimization", "A/B Concepts", "Photoshop & 3D"],
  },
  "social-media": {
    summary:
      "Monthly content calendars, hook scripting, LinkedIn/X ghostwriting, and growth tracking.",
    tags: ["Content Calendars", "Hook Scripts", "Analytics"],
  },
  "talent-management": {
    summary:
      "End-to-end creator operations, team coordination, upload pipelines, and QA.",
    tags: ["Creator Ops", "Crew Coordination", "Workflows"],
  },
  "brand-deals": {
    summary:
      "Brand media kits, INR sponsorship rate cards, outbound pitching, and deal closing.",
    tags: ["Media Kits", "Rate Cards", "Sponsorships"],
  },
  agency: {
    summary:
      "Dedicated multi-disciplinary creative pods for scaling channels and D2C launches.",
    tags: ["Full Creative Pod", "Producer Lead", "Scale Ops"],
  },
};

export const RATE_TYPES: Record<string, string> = {
  "per-project": "/ project",
  "per-video": "/ video",
  "per-month": "/ month",
  "per-thumbnail": "/ thumbnail",
};
