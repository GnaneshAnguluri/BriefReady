import { VAGUE_WORDS } from './vagueWords.js';

// Shared pieces for the patterns below
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
const DAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thurs|fri|sat|sun)';
const NUMWORD =
  '(?:\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|a|an|ek|do|teen|char|chaar|paanch|das)';
const FESTIVAL = '(?:diwali|holi|eid|christmas|new\\s+year|dussehra|navratri|pongal|onam|rakhi)';
const CURRENCY_WORD = '(?:rupe\\w*|rupay\\w*|rupiya|rs\\.?|inr|usd|dollars?|bucks|\\/-)';
const MULT = '(?:k|lakh|lakhs|lac|lacs|thousand|hazar|hazaar|grand)';

export const SLOTS = [
  { id: 'remaining_assets', label: 'Text and logo responsibility', weight: 8, clear: [], vague: [] },
  {
    id: 'deadline',
    label: 'Deadline',
    weight: 10,
    clear: [
      // 20 Dec, 20th December, 20th of Dec
      new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MON}\\b(?:,?\\s+\\d{4}\\b)?`, 'i'),
      // Dec 20, December 20th
      new RegExp(`\\b${MON}\\.?\\s*\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4}\\b)?`, 'i'),
      // 2026-12-20, 20/12, 20-12-2026
      /\b\d{4}-\d{1,2}-\d{1,2}\b/,
      /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/,
      /\b\d{1,2}-\d{1,2}-\d{2,4}\b/,
      // within 2 hours, 3 days, 2-3 weeks, a month, ek hafta, do din
      new RegExp(
        `\\b(?:(?:within|in|under|next|agle)\\s+)?${NUMWORD}\\s*(?:-|to)?\\s*(?:\\d+\\s*)?(?:hours?|hrs?|ghante|ghanta|din|days?|hafte|hafta|weeks?|wks?|months?|mahine|mahina)(?:\\s+(?:mein|me|main))?\\b`,
        'i'
      ),
      /\bfortnight\b/i,
      /\bend\s+of\s+(?:the\s+)?(?:this\s+|next\s+)?(?:week|month|year)\b/i,
      new RegExp(`\\b(?:this|next|coming)\\s+(?:week(?:end)?|month|${DAY})\\b`, 'i'),
      new RegExp(`\\b(?:by|before|till|until|on|tak)\\s+(?:${DAY}|tomorrow|tonight|today|weekend|eod|${FESTIVAL})\\b`, 'i'),
      new RegExp(`\\b(?:${DAY}|kal|parso|aaj|${FESTIVAL})\\s+(?:tak|se\\s+pehle)\\b`, 'i'),
      /\b(?:tomorrow|tonight|today)\b/i,
    ],
    vague: VAGUE_WORDS.deadline,
    deliverableTemplate: (val) => `Delivery timeline: ${val}`,
  },
  {
    id: 'quantity',
    label: 'Quantity & Length',
    weight: 9,
    clear: [
      new RegExp(
        `\\b${NUMWORD}\\s*(?:-|to)?\\s*(?:\\d+\\s*)?(?:[a-z]+\\s+){0,2}?(?:posts?|reels?|videos?|articles?|blogs?|blog\\s+posts?|creatives?|thumbnails?|carousels?|stories|words?|minutes?|mins?|seconds?|secs?)\\b`,
        'i'
      ),
      new RegExp(`\\b${NUMWORD}\\s*(?:per|a|every|each)\\s*(?:day|week|month)\\b`, 'i'),
    ],
    vague: VAGUE_WORDS.quantity,
    deliverableTemplate: (val) => `Quantity/length: ${val}`,
  },
  {
    id: 'pages',
    label: 'Pages',
    weight: 9,
    clear: [
      // 5 pages, 4-5 pages, five pages, single page, one-pager
      new RegExp(`\\b(?:${NUMWORD}|single)\\s*(?:-|to)?\\s*(?:\\d+\\s*)?(?:pages?|pager|screens?)\\b`, 'i'),
      /\bone[-\s]?pager\b/i,
      // Home, About, Contact
      /\b(?:home|about(?:\s*us)?|contact(?:\s*us)?|services|menu|gallery|pricing|blog|faq|products?|shop|checkout|cart|landing|portfolio|team|careers)\s*(?:page)?(?:\s*(?:,|and|aur|&|\/)\s*(?:home|about(?:\s*us)?|contact(?:\s*us)?|services|menu|gallery|pricing|blog|faq|products?|shop|checkout|cart|portfolio|team|careers))+\b/i,
      /\b(?:home|about|contact|services|menu|pricing|gallery|portfolio)\s+pages?\b/i,
      /\b(?:about\s*us|contact\s*us|landing\s*page)\b/i,
    ],
    vague: VAGUE_WORDS.pages,
    deliverableTemplate: (val) => `Pages included: ${val}`,
  },
  {
    id: 'features',
    label: 'Features',
    weight: 9,
    multi: true,
    clear: [
      /\b(?:(?:no|without|do not need|don['’]t need|not)\s+)?(?:online\s+)?(?:contact\s*form|enquiry\s*form|inquiry\s*form|online\s*ordering|online\s*orders?|order\s*tracking|payment(?:\s*gateway)?|payments|upi|cod|cash\s*on\s*delivery|login|log\s*in|signup|sign\s*up|registration|authentication|booking|bookings|appointment|appointments|reservation|shopping\s*cart|cart|checkout|search\s*bar|search|filters?|admin\s*panel|dashboard|live\s*chat|chatbot|chat\s*bot|whatsapp\s*(?:button|integration|chat|booking)|photo\s*gallery|gallery|testimonials|reviews|ratings|newsletter|subscriptions?|google\s*maps?|maps?\s*integration|notifications?|otp|invoices?|inventory|wishlist|multi[-\s]?language|blog)\b(?:\s+nahi(?:\s+chahiye)?)?/i,
    ],
    vague: VAGUE_WORDS.features,
    deliverableTemplate: (val) => `Features: ${val}`,
  },
  {
    id: 'content',
    label: 'Content Owner',
    weight: 8,
    clear: [
      /\b(?:i|we|cousin|team|client|mai|main|hum|my\s+\w+)\s+(?:will\s+)?(?:send|provide|share|give|bhej|de)\w*\s+(?:all\s+|the\s+|my\s+|our\s+)?(?:photos?|images?|pictures?|pics?|text|copy|content|logos?|videos?|footage|details?|material|data)\b/i,
      /\b(?:i|we)['’]ll\s+(?:send|provide|share|give)\s+(?:\w+\s+){0,2}(?:photos?|images?|pictures?|pics?|text|copy|content|logos?|videos?|footage|details?|material)\b/i,
      /\b(?:photos?|images?|pics?|text|copy|content|logos?|videos?|footage)\s+(?:are\s+|is\s+)?(?:ready|available|hai|de\s*dunga|bhej\s*dunga|main\s+dunga|mai\s+dunga|hum\s+denge)\b/i,
      /\b(?:you|freelancer|aap|tum)\s+(?:write|create|arrange|provide|likho|likhna|banao|banana)\s+(?:the\s+)?(?:content|copy|text|photos?|images?)\b/i,
      /\b(?:content|text|copy)\s+(?:aap|tum|you)\s+(?:likho|likhna|write|banao)\b/i,
      /\bneed\s+(?:copywriting|stock\s*photos?|content\s*writing)\b/i,
    ],
    vague: VAGUE_WORDS.content,
    deliverableTemplate: (val) => `Content responsibility: ${val}`,
  },
  {
    id: 'budget',
    label: 'Budget',
    weight: 8,
    clear: [
      // budget is 10rupess, budget around 15k, budget: ₹20,000
      new RegExp(
        `\\bbudget\\s*(?:is|hai|of|:|around|approx\\.?|about|~|-|upto|up\\s+to)?\\s*(?:₹|rs\\.?|inr|\\$|usd)?\\s*\\d[\\d,.]*\\s*(?:${MULT}\\b)?\\s*(?:${CURRENCY_WORD})?`,
        'i'
      ),
      // ₹15,000 · Rs 20k · $500
      new RegExp(`(?:₹|rs\\.?|inr|\\$|usd)\\s*\\d[\\d,.]*(?:\\s*${MULT}\\b)?`, 'i'),
      // 15000 rupees · 20k · 1.5 lakh · 10 hazar
      new RegExp(`\\b\\d[\\d,.]*\\s*(?:${MULT}|${CURRENCY_WORD})(?![a-z])(?!\\s*(?:video|resolution|display|quality|footage))`, 'i'),
    ],
    vague: VAGUE_WORDS.budget,
    deliverableTemplate: (val) => `Agreed budget: ${val}`,
  },
  {
    id: 'definition_of_done',
    label: 'Definition of Done',
    weight: 7,
    clear: [
      /\b(?:after\s+(?:client|my|our)\s+approv\w*|client\s+approv\w*|once\s+(?:i|we)\s+approve|once\s+approved|sign\s*off|final\s+handover|handover|hand\s+over|go\s*live|goes\s+live|when\s+it(?:['’]s|\s+is)\s+live|live\s+on\s+(?:the\s+)?domain|deployed\s+and\s+tested|launch\s+ready|source\s+files|final\s+files)\b/i,
    ],
    vague: VAGUE_WORDS.definition_of_done,
    deliverableTemplate: (val) => `Done when: ${val}`,
  },
  {
    id: 'design',
    label: 'Design & Style',
    weight: 6,
    clear: [
      /(?:https?:\/\/\S+|www\.\S+)/i,
      /\b(?:reference\s+(?:link|site|website)s?|figma|canva|brand\s+guidelines|brand\s+colou?rs?|colou?r\s+palette|dark\s+(?:mode|theme)|light\s+(?:mode|theme)|minimalist|flat\s+logo|3d\s+logo|mascot|wordmark|monogram)\b/i,
      /\b(?:blue|red|green|black|white|yellow|orange|purple|pink|gold|golden|brown|grey|gray|navy|teal|maroon)(?:\s+(?:and|&)\s+\w+)?\s+(?:theme|colou?rs?|palette|colou?r\s+scheme)\b/i,
    ],
    vague: VAGUE_WORDS.design,
    deliverableTemplate: (val) => `Design direction: ${val}`,
  },
  {
    id: 'domain',
    label: 'Domain & Hosting',
    weight: 5,
    clear: [
      /\b(?:i\s+have\s+(?:a\s+)?domain|already\s+have\s+(?:a\s+)?domain|own\s+domain|my\s+domain|domain\s+hai|hosting\s+hai|domain\s+nahi\s+hai|no\s+domain|need\s+(?:a\s+)?domain|buy\s+(?:a\s+)?domain|have\s+hosting|need\s+hosting|godaddy|namecheap|hostinger|bluehost|vercel|netlify)\b/i,
      /(?<![@\w.])(?!(?:gmail|yahoo|outlook|hotmail|icloud)\.)[a-z0-9-]{2,}\.(?:com|in|co\.in|org|net|io|store|shop)\b/i,
    ],
    vague: VAGUE_WORDS.domain,
    deliverableTemplate: (val) => `Domain/Hosting: ${val}`,
  },
];

// Project types. The type whose keyword appears FIRST in the message wins.
export const PROJECT_TYPES = {
  website: {
    id: 'website',
    label: 'Website',
    keywords: [
      'website', 'websites', 'web site', 'webpage', 'web page', 'webpages', 'site', 'web app', 'web application',
      'landing page', 'ecommerce', 'e-commerce', 'online store', 'online shop', 'portfolio site', 'wordpress', 'shopify', 'wix',
    ],
    slotIds: ['deadline', 'pages', 'features', 'content', 'budget', 'definition_of_done', 'design', 'domain'],
  },
  app: {
    id: 'app',
    label: 'Mobile App',
    keywords: ['app', 'apps', 'android', 'ios', 'iphone app', 'mobile app', 'mobile application', 'flutter', 'react native', 'play store', 'app store'],
    slotIds: ['deadline', 'features', 'content', 'budget', 'definition_of_done', 'design'],
  },
  logo: {
    id: 'logo',
    label: 'Logo & Branding',
    keywords: ['logo', 'branding', 'brand identity', 'brand kit', 'visiting card', 'business card', 'flyer', 'poster', 'banner', 'brochure'],
    slotIds: ['deadline', 'design', 'content', 'budget', 'definition_of_done'],
  },
  social: {
    id: 'social',
    label: 'Social Media',
    keywords: ['instagram', 'insta', 'social media', 'facebook posts', 'linkedin posts', 'creatives', 'carousel', 'carousels', 'thumbnails', 'thumbnail'],
    slotIds: ['quantity', 'deadline', 'design', 'content', 'budget', 'definition_of_done'],
  },
  video: {
    id: 'video',
    label: 'Video',
    keywords: ['video editing', 'video editor', 'video edited', 'videos edited', 'edit a video', 'edit this video', 'edit video', 'edit videos', 'edit my video', 'video edit', 'reel', 'reels', 'youtube video', 'youtube videos', 'promo video', 'explainer video', 'intro video', 'animated video', 'animation'],
    slotIds: ['quantity', 'deadline', 'content', 'design', 'budget', 'definition_of_done'],
  },
  writing: {
    id: 'writing',
    label: 'Content Writing',
    keywords: ['blog post', 'blog posts', 'article', 'articles', 'copywriting', 'content writing', 'write content', 'product descriptions', 'seo content', 'video script', 'youtube script'],
    slotIds: ['quantity', 'deadline', 'content', 'budget', 'definition_of_done'],
  },
  general: {
    id: 'general',
    label: 'General Project',
    keywords: [],
    slotIds: ['deadline', 'budget', 'content', 'definition_of_done'],
  },
};

export const SLOT_MAP = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
