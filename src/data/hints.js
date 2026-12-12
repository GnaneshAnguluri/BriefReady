// Plain-language explanations shown next to unclear and missing items.

export const UNCLEAR_HINTS = {
  deadline: 'A speed word, not a date. "Quickly" can mean 3 days or 3 weeks.',
  quantity: 'No exact number, so effort and price cannot be estimated.',
  pages: 'No page names or count, so the scope cannot be estimated.',
  features: 'Does not say which features, so the scope is open-ended.',
  budget: 'No amount. "Affordable" means a different number to everyone.',
  design: 'A style word, not a spec. Ask for 2–3 reference sites.',
  content: 'Does not commit to who provides the text and images, or when.',
  definition_of_done: 'No clear point at which the work counts as finished.',
  domain: 'Leaves domain and hosting ownership open.',
};

export const MISSING_HINTS = {
  remaining_assets: 'Photos are covered. Confirm who will supply the text and logo, if needed.',
  deadline: 'No delivery date given.',
  quantity: 'How many pieces, and how long each one is, is not stated.',
  pages: 'Number and names of pages not stated.',
  features: 'What the product must do is not stated.',
  content: 'Who provides the text, photos and logo is not stated.',
  budget: 'No budget mentioned.',
  definition_of_done: 'When the project counts as finished is not stated.',
  design: 'No style direction or references.',
  domain: 'Domain and hosting not mentioned.',
};

export const VERDICT = {
  red: 'Not ready to quote: get answers first',
  yellow: 'Almost there: a few decisions pending',
  green: 'Ready to quote and start',
};
