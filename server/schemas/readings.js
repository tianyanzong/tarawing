'use strict';
// Draws, charts, daily cards, notes, report texts and consultations.
const { z } = require('zod');
const { isValidTimeZone } = require('../domain/astrology/timezone');
const { READING_TYPES, REQUESTED_TYPES } = require('../domain/readingTypes');

// Far years take minutes to calculate, so a chart must be within these.
const CHART_YEARS = { first: 1800, last: 2200 };
// Times are stored as text in this one form, so a search must use it too.
const storedTime = z.string().datetime({ offset: true }).transform((value) => new Date(value).toISOString());
// Round-tripping through Date rejects impossible dates such as 1992-02-30,
// which Date.UTC would otherwise silently roll into the next month.
const calendarDate = z.string().refine((value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}, { message: 'Birth date must be a real date in YYYY-MM-DD format.' }).refine((value) => {
  const year = Number(value.slice(0, 4));
  return year >= CHART_YEARS.first && year <= CHART_YEARS.last;
}, { message: `The year must be from ${CHART_YEARS.first} to ${CHART_YEARS.last}.` });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Birth time must be HH:mm (24-hour).');
// Real-world UTC offsets span UTC-12:00 to UTC+14:00.
const utcOffsetMinutes = z.number().int().min(-720).max(840);
// One person's birth data; the second person in synastry is checked alike.
const birthPlaceAndTime = {
  birthTime: clockTime.optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  timeZone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone.').optional(),
  timezoneOffsetMinutes: utcOffsetMinutes.optional(),
};
const personName = z.string().trim().max(40).optional();

module.exports = {
  placeQuery: z.object({ q: z.string().trim().min(1).max(60) }),
  readingsQuery: z.object({
    q: z.string().trim().max(200).optional(),
    type: z.enum(Object.keys(READING_TYPES)).optional(),
    from: storedTime.optional(),
    to: storedTime.optional(),
  }),
  adminReadingsQuery: z.object({
    q: z.string().trim().max(200).optional(),
    type: z.enum(Object.keys(READING_TYPES)).optional(),
  }),
  dailyCardQuery: z.object({ date: calendarDate }),
  drawDailyCard: z.object({
    date: calendarDate,
    topic: z.enum(['relationships', 'career', 'money']).optional(),
  }),
  saveOutcome: z.object({ note: z.string().max(1000) }),
  createReading: z.object({
    type: z.enum(REQUESTED_TYPES),
    question: z.string().max(500).optional(),
    // Note: no `deck` field. Single-card draws use `type` itself as the
    // deck name ('tarot'/'playing_cards'); Sacred Layout
    // spreads each have exactly one correct deck, enforced server-side in
    // cardService.SPREAD_DECK — never client-selectable.
    // Astrology natal chart
    birthDate: calendarDate.optional(),
    birthPlace: z.string().max(200).optional(),
    ...birthPlaceAndTime,
    // Transits
    transitDate: calendarDate.optional(),
    transitTime: clockTime.optional(),
    // Synastry
    name: personName,
    partner: z.object({ name: personName, birthDate: calendarDate, ...birthPlaceAndTime }).optional(),
    // Chosen by the browser for one draw; asking again with it gives the same reading.
    requestId: z.string().uuid().optional(),
    // SHA-256 of the visitor's draw gesture; mixed into the shuffle seed.
    entropy: z.string().regex(/^[0-9a-f]{64}$/, 'Entropy must be 64 lowercase hex characters.').optional(),
  }),
  exportPdfQuery: z.object({
    tier: z.enum(['detail', 'deep_insights']).default('detail'),
  }),
  saveAiText: z.object({ text: z.string().min(1) }),
  askFollowUp: z.object({ question: z.string().trim().min(1).max(500) }),
  readingNotes: z.object({ notes: z.string().max(10_000).default('') }),
  createConsult: z.object({ question: z.string().trim().min(1).max(1000) }),
  consultReply: z.object({ reply: z.string().trim().min(1).max(4000) }),
};
