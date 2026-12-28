'use strict';
// The parts a Deep Insights reply must have, and how they become one report. The model
// fills in the parts; headings, lists and their order are set here, so every report is
// laid out the same way whichever provider wrote it.
const { z } = require('zod');
const { heading } = require('../domain/reportDoc');

const NEEDS_REVIEW = '[[NEEDS_REVIEW]]';

const REPORT = z.object({
  summary: z.string().describe('One sentence that sets the core of the reading and answers the question directly.'),
  dimension_analysis: z.array(z.object({
    title: z.string().describe('Short heading that names the finding, not a card or planet alone.'),
    basis: z.array(z.string()).describe('The cards with positions, or points with signs, houses or aspects, that this part reads together. Empty only for a month without contacts.'),
    analysis: z.string().describe('The interpretation, in short paragraphs separated by a blank line.'),
  })),
  actionable_advice: z.object({
    title: z.string().describe('Heading for this part, in the language of the report.'),
    steps: z.array(z.string()).describe('Each step: what to do, with whom or what, and when or for how long.'),
  }),
  caution: z.object({
    title: z.string().describe('Heading for this part, in the language of the report.'),
    text: z.string().describe('The blind spot this reading points to, and the sign that would show it.'),
  }),
});

const { $schema: _dialect, ...JSON_SCHEMA } = z.toJSONSchema(REPORT);
/** Sent to the providers that can hold a reply to it. Limits they do not know are checked below. */
const REPORT_SCHEMA = { name: 'deep_insights_report', schema: JSON_SCHEMA };

// For the providers that only promise some JSON, the shape has to be in the words.
const SHAPE = JSON.stringify({
  summary: '...',
  dimension_analysis: [{ title: '...', basis: ['...', '...'], analysis: '...' }],
  actionable_advice: { title: '...', steps: ['...', '...'] },
  caution: { title: '...', text: '...' },
});

/** Removes the Markdown a model adds although it was told not to. */
const withoutMarkdown = (source) => String(source || '')
  .replace(/\r\n/g, '\n')
  .replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*\|?\s*\n/gm, '')
  .replace(/^\s*\|(.*)\|\s*$/gm, (_, row) => row.split('|').map((cell) => cell.trim()).join(' - '))
  .replace(/^\s{0,3}#{1,6}\s+/gm, '')
  .replace(/\*\*|__|`/g, '')
  .replace(/^(\s*)\*\s+/gm, '$1- ')
  .replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)')
  .replace(/(^|[\s(])([*_])(\S|\S[^*_\n]*?\S)\2(?=[\s).,;:!?]|$)/gm, '$1$3')
  .trim();

// Only the headings set here may be headings.
const paragraphs = (source) => withoutMarkdown(source).replace(/^[^\S\n]*={2,}\s*(.*?)\s*={2,}[^\S\n]*$/gm, '$1');
const oneLine = (source) => paragraphs(source).replace(/\s+/g, ' ').trim();
const step = (source) => oneLine(source).replace(/^(?:\d{1,2}[.)]|[-•])\s+/, '');
const filled = (items) => items.filter(Boolean);

/** The JSON object in a reply, also when it came in a code fence or with a sentence around it. */
function jsonIn(source) {
  try {
    return JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
}

/** A reply's parts, cleaned, or null when one is missing or empty. */
function parseReportReply(source) {
  const reply = REPORT.safeParse(jsonIn(String(source || '')));
  if (!reply.success) return null;
  const { summary, dimension_analysis: dimensions, actionable_advice: advice, caution } = reply.data;
  const parts = {
    summary: oneLine(summary),
    dimensions: dimensions.map(({ title, basis, analysis }) => ({
      title: oneLine(title), basis: filled(basis.map(oneLine)), analysis: paragraphs(analysis),
    })),
    advice: { title: oneLine(advice.title), steps: filled(advice.steps.map(step)) },
    caution: { title: oneLine(caution.title), text: paragraphs(caution.text) },
  };
  const whole = parts.summary && parts.dimensions.length
    && parts.dimensions.every(({ title, analysis }) => title && analysis)
    && parts.advice.title && parts.advice.steps.length && parts.caution.title && parts.caution.text;
  return whole ? parts : null;
}

/** The parts as marked text, which reportDoc.js stores as a document and as plain text. */
const reportText = ({ summary, dimensions, advice, caution }) => [
  summary,
  ...dimensions.flatMap(({ title, basis, analysis }) => ['', heading(title), ...(basis.length ? [basis.join(' + '), ''] : []), analysis]),
  '', heading(advice.title), ...advice.steps.map((text, index) => `${index + 1}. ${text}`),
  '', heading(caution.title), caution.text,
].join('\n');

module.exports = {
  NEEDS_REVIEW, REPORT_SCHEMA, SHAPE, parseReportReply, reportText, withoutMarkdown,
};
