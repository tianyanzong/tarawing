'use strict';
// The library, the FAQ and page views.
const { z } = require('zod');

module.exports = {
  articleSave: z.object({
    id: z.string().optional(),
    title: z.string().min(1).max(200),
    slug: z.string().min(1).max(200),
    category: z.string().min(1).max(60),
    body: z.string().min(1),
    published: z.boolean().default(true),
  }),
  faqSave: z.object({
    question: z.string().min(1),
    answer: z.string().min(1),
    category: z.string().default('general'),
    sortOrder: z.number().int().min(-1_000_000).max(1_000_000).default(0),
  }),
  track: z.object({
    path: z.string().min(1).max(200),
    referrer: z.string().max(300).optional(),
  }),
};
