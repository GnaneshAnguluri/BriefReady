import { VAGUE_WORDS } from './vagueWords.js';

export const SLOTS = [
  {
    id: 'deadline',
    label: 'Deadline',
    weight: 10,
    clear: [
      /\b\d{1,2}(?:st|nd|rd|th)?\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i,
      /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*\d{1,2}(?:st|nd|rd|th)?\b/i,
      /\b\d+\s*(?:din|days?|hafte|weeks?|months?|mahine)\b/i,
      /\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/,
      /\bnext\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
      /\bby\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|weekend)\b/i,
    ],
    vague: VAGUE_WORDS.deadline,
    deliverableTemplate: (val) => `Delivery timeline: ${val}`,
  },
  {
    id: 'pages',
    label: 'Pages',
    weight: 9,
    clear: [
      /\b\d+\s*pages?\b/i,
      /\b(?:home|about(?:\s*us)?|contact(?:\s*us)?|services|menu|gallery|pricing|blog|faq|products?|shop|checkout|cart|landing)\s*(?:page)?(?:\s*,\s*(?:home|about(?:\s*us)?|contact(?:\s*us)?|services|menu|gallery|pricing|blog|faq|products?|shop|checkout|cart))+\b/i,
      /\b(?:home|about\s*us|contact\s*us|landing\s*page|menu\s*page|pricing\s*page)\b/i,
    ],
    vague: VAGUE_WORDS.pages,
    deliverableTemplate: (val) => `Pages included: ${val}`,
  },
  {
    id: 'features',
    label: 'Features',
    weight: 9,
    clear: [
      /\b(?:contact\s*form|online\s*ordering|order\s*online|sell\s+(?:my\s+|our\s+)?(?:products?|items?|goods?)\s+online|(?:online\s+)?payments?(?:\s*gateway)?|upi|cod|cash\s*on\s*delivery|login|signup|sign\s*up|authentication|booking|appointment|shopping\s*cart|cart|checkout|search\s*bar|filters?|admin\s*panel|dashboard|live\s*chat|whatsapp\s*(?:button|integration)|photo\s*gallery|blog|google\s*maps?|notifications?|otp)\b/i,
    ],
    vague: VAGUE_WORDS.features,
    deliverableTemplate: (val) => `Features: ${val}`,
  },
  {
    id: 'content',
    label: 'Content Owner',
    weight: 8,
    clear: [
      /\b(?:i|we|cousin|team|client|mai|main|hum)\s+(?:will\s+)?(?:send|provide|share|give|bhej|de)\w*\s+(?:all\s+|the\s+|my\s+|our\s+)?(?:photos?|images?|pictures?|text|copy|content|logos?|videos?|details?|material)\b/i,
      /\b(?:photos?|images?|text|copy|content|logos?)\s+(?:are\s+)?(?:ready|available|hai|de\s*dunga|bhej\s*dunga)\b/i,
      /\b(?:you|freelancer)\s+(?:write|create|arrange|provide)\s+(?:the\s+)?(?:content|copy|text|photos?|images?)\b/i,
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
      /(?:₹|rs\.?|inr|\$|usd)\s*\d[\d,]*(?:\s*[kKlL])?/i,
      /\b\d[\d,]*\s*(?:rupees?|rs\.?|inr|usd|dollars?|k|lakh|thousand)\b/i,
      /\bbudget\s*(?:is|hai|:)?\s*(?:₹|rs\.?|inr|\$)?\s*\d[\d,]*/i,
    ],
    vague: VAGUE_WORDS.budget,
    deliverableTemplate: (val) => `Agreed budget: ${val}`,
  },
  {
    id: 'definition_of_done',
    label: 'Definition of Done',
    weight: 7,
    clear: [
      /\b(?:after\s+client\s+approv\w*|client\s+approv\w*|sign\s*off|final\s+handover|handover|go\s*live|live\s+on\s+domain|deployed\s+and\s+tested|launch\s+ready)\b/i,
    ],
    vague: VAGUE_WORDS.definition_of_done,
    deliverableTemplate: (val) => `Done when: ${val}`,
  },
  {
    id: 'design',
    label: 'Design & Style',
    weight: 6,
    clear: [
      /\b(?:https?:\/\/\S+|www\.\S+)\b/i,
      /\b(?:reference\s+link|figma|canva|brand\s+guidelines|color\s+palette|dark\s+mode|light\s+mode|minimalist|flat\s+logo|3d\s+logo|mascot|wordmark|monogram)\b/i,
    ],
    vague: VAGUE_WORDS.design,
    deliverableTemplate: (val) => `Design direction: ${val}`,
  },
  {
    id: 'domain',
    label: 'Domain & Hosting',
    weight: 5,
    clear: [
      /\b(?:i\s+have\s+(?:a\s+)?domain|already\s+have\s+(?:a\s+)?domain|own\s+domain|domain\s+hai|hosting\s+hai|need\s+(?:a\s+)?domain|buy\s+domain|godaddy|namecheap|hostinger|vercel|netlify)\b/i,
    ],
    vague: VAGUE_WORDS.domain,
    deliverableTemplate: (val) => `Domain/Hosting: ${val}`,
  },
];

export const PROJECT_TYPES = {
  website: {
    id: 'website',
    label: 'Website',
    keywords: ['website', 'site', 'web app', 'landing page', 'ecommerce', 'e-commerce', 'online store', 'web page'],
    slotIds: ['deadline', 'pages', 'features', 'content', 'budget', 'definition_of_done', 'design', 'domain'],
  },
  app: {
    id: 'app',
    label: 'Mobile App',
    keywords: ['app', 'android', 'ios', 'mobile app', 'flutter', 'react native'],
    slotIds: ['deadline', 'features', 'content', 'budget', 'definition_of_done', 'design'],
  },
  logo: {
    id: 'logo',
    label: 'Logo & Branding',
    keywords: ['logo', 'branding', 'brand identity', 'brand kit', 'visiting card', 'flyer', 'poster'],
    slotIds: ['deadline', 'design', 'content', 'budget', 'definition_of_done'],
  },
  general: {
    id: 'general',
    label: 'General Project',
    keywords: [],
    slotIds: ['deadline', 'budget', 'content', 'definition_of_done'],
  },
};

export const SLOT_MAP = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
