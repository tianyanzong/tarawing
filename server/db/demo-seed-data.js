'use strict';
const { computeNatalChart } = require('../services/astrologyService');
const { heading, readReport } = require('../domain/reportDoc');
const { generateDetailedReportBundle, simpleReportBundle } = require('../services/reportService');

// The demo chart is computed, never hand-written, so it cannot drift from what
// the app would produce for the same birth data.
const DEMO_NATAL = {
  type: 'astrology_natal',
  question: 'What should I understand about my current chapter?',
  inputData: {
    type: 'astrology_natal',
    birthDate: '1992-04-18',
    birthTime: '08:30',
    latitude: -33.8688,
    longitude: 151.2093,
    timezoneOffsetMinutes: 600,
  },
};
const DEMO_NATAL_CHART = computeNatalChart(DEMO_NATAL.inputData);

const DEMO_USER = {
  name: 'Demo Stargazer',
  email: 'demo@tarawing.app',
  password: 'demo2026',
};

const DEMO_READINGS = [
  {
    id: 'demo_rd_tarot_fool',
    type: 'tarot',
    question: 'What should I focus on this week?',
    status: 'new',
    inputData: { type: 'tarot', question: 'What should I focus on this week?' },
    resultBasic: {
      deck: 'tarot',
      cards: [{
        position: 'Draw',
        card: {
          name: 'The Fool',
          meaning: 'New beginnings, innocence, a leap of faith into the unknown.',
          reversed: false,
          arcana: 'major',
          num: 0,
        },
      }],
    },
    createdAt: '2026-10-20T09:00:00.000Z',
  },
  {
    id: 'demo_rd_lenormand_pair',
    type: 'lenormand_pair',
    question: 'Which opportunity deserves my attention?',
    status: 'new',
    inputData: { type: 'lenormand_pair', question: 'Which opportunity deserves my attention?' },
    resultBasic: {
      spread: 'lenormand_pair',
      label: 'Lenormand Pair',
      deck: 'lenormand',
      cards: [
        {
          position: 'Subject',
          card: {
            n: 22,
            name: 'Crossroad',
            meaning: 'A choice, options, a decision point.',
          },
        },
        {
          position: 'Modifier',
          card: {
            n: 1,
            name: 'Rider',
            meaning: 'News, messages, something arriving soon.',
          },
        },
      ],
    },
    createdAt: '2026-10-21T09:00:00.000Z',
  },
  {
    id: 'demo_rd_holy_triangle',
    type: 'holy_triangle',
    question: 'How can I move this project forward?',
    status: 'detail_paid',
    inputData: { type: 'holy_triangle', question: 'How can I move this project forward?' },
    resultBasic: {
      spread: 'holy_triangle',
      label: 'Holy Triangle',
      deck: 'tarot',
      cards: [
        {
          position: 'Past',
          card: {
            name: 'The Hermit',
            meaning: 'Introspection, solitude, seeking inner guidance.',
            reversed: false,
            arcana: 'major',
            num: 9,
          },
        },
        {
          position: 'Present',
          card: {
            name: 'Two of Wands',
            meaning: 'A choice or partnership forming around passion, ambition, and creative drive.',
            reversed: false,
            arcana: 'minor',
            suit: 'wands',
            rank: 'Two',
          },
        },
        {
          position: 'Future',
          card: {
            name: 'The Sun',
            meaning: 'Clarity, vitality, success plainly visible.',
            reversed: false,
            arcana: 'major',
            num: 19,
          },
        },
      ],
    },
    detailed: true,
    deepInsights: `${heading('WHAT THE CARDS ASK')}\n${'The project does not need more research first. It needs one visible commitment. Choose the direction that can survive contact with reality, announce the next milestone, and let the result teach you the rest.'}`,
    createdAt: '2026-10-22T09:00:00.000Z',
  },
  {
    id: 'demo_rd_astrology_natal',
    ...DEMO_NATAL,
    status: 'new',
    resultBasic: DEMO_NATAL_CHART,
    createdAt: '2026-10-23T09:00:00.000Z',
  },
  {
    id: 'demo_rd_playing_card',
    type: 'playing_cards',
    question: 'Will the negotiation move forward?',
    status: 'detail_unpaid',
    inputData: { type: 'playing_cards', question: 'Will the negotiation move forward?' },
    resultBasic: {
      deck: 'playing_cards',
      cards: [{
        position: 'Draw',
        card: {
          name: 'Ace of Spades',
          meaning: 'Points to a fresh start or turning point in challenge, effort, and hard truth.',
          suit: 'Spades',
          rank: 'A',
        },
      }],
    },
    detailed: true,
    createdAt: '2026-10-24T09:00:00.000Z',
  },
  {
    id: 'demo_rd_gypsy_cross',
    type: 'gypsy_cross',
    question: 'What is blocking a calmer routine?',
    status: 'detail_unpaid',
    inputData: { type: 'gypsy_cross', question: 'What is blocking a calmer routine?' },
    resultBasic: {
      spread: 'gypsy_cross',
      label: 'Gypsy Cross',
      deck: 'playing_cards_36',
      cards: [
        { position: 'Situation', card: { name: '8 of Clubs', meaning: 'Momentum building around work, ambition, and communication.', suit: 'Clubs', rank: '8' } },
        { position: 'Obstacle', card: { name: 'King of Diamonds', meaning: 'An authoritative influence steering money and material matters.', suit: 'Diamonds', rank: 'K' } },
        { position: 'Past', card: { name: '9 of Hearts', meaning: 'A wish nearing fulfillment in love and relationships.', suit: 'Hearts', rank: '9' } },
        { position: 'Future', card: { name: '6 of Spades', meaning: 'Harmony returning to challenge, effort, and hard truth.', suit: 'Spades', rank: '6' } },
        { position: 'Outcome', card: { name: 'Queen of Clubs', meaning: 'An intuitive, nurturing influence guiding work, ambition, and communication.', suit: 'Clubs', rank: 'Q' } },
      ],
    },
    detailed: true,
    createdAt: '2026-10-25T09:00:00.000Z',
  },
];

const DEMO_ORDERS = [
  {
    id: 'demo_order_detail_spreads',
    readingId: 'demo_rd_holy_triangle',
    productCode: 'detail_spreads',
    amountCents: 399,
    channel: 'qr:demo',
    status: 'paid',
    paidAt: '2026-10-22T09:10:00.000Z',
    createdAt: '2026-10-22T09:05:00.000Z',
  },
  {
    id: 'demo_order_deep_spreads',
    readingId: 'demo_rd_holy_triangle',
    productCode: 'deep_insights_spreads',
    amountCents: 599,
    channel: 'qr:demo',
    status: 'paid',
    paidAt: '2026-10-22T09:20:00.000Z',
    createdAt: '2026-10-22T09:15:00.000Z',
  },
  {
    id: 'demo_order_pending_astrology',
    readingId: 'demo_rd_astrology_natal',
    productCode: 'detail_astrology',
    amountCents: 599,
    channel: null,
    status: 'pending',
    paidAt: null,
    createdAt: '2026-10-23T09:10:00.000Z',
  },
];

const DEMO_NOTIFICATIONS = [
  {
    id: 'demo_notice_detail_ready',
    type: 'payment',
    message: 'Your payment was received - the detailed report is now unlocked.',
    isRead: false,
    createdAt: '2026-10-22T09:10:00.000Z',
  },
  {
    id: 'demo_notice_deep_ready',
    type: 'payment',
    message: 'Your Deep Insights report is ready.',
    isRead: false,
    createdAt: '2026-10-22T09:20:00.000Z',
  },
  {
    id: 'demo_notice_astrology_pending',
    type: 'order',
    message: 'Your astrology detailed report order is awaiting payment.',
    isRead: true,
    createdAt: '2026-10-23T09:10:00.000Z',
  },
];

const DEMO_CONSULTATIONS = [
  {
    id: 'demo_consultation_progress',
    name: 'Demo Stargazer',
    contact: 'demo@tarawing.app',
    question: 'How should I use the current reading in a practical way?',
    status: 'answered',
    adminReply: 'Choose one concrete action within 48 hours, then review what changed before drawing again.',
    createdAt: '2026-10-24T10:00:00.000Z',
  },
];

// Free and detailed reports come from the same writers the app uses.
const NONE = { text: null, doc: null };
for (const reading of DEMO_READINGS) {
  const row = { type: reading.type, question: reading.question, result_basic: reading.resultBasic };
  const simple = simpleReportBundle(row);
  const detailed = reading.detailed
    ? generateDetailedReportBundle(row, { asOf: new Date(reading.createdAt) })
    : null;
  const deep = reading.deepInsights ? readReport(reading.deepInsights) : NONE;
  Object.assign(reading, {
    simpleReport: simple.text,
    simpleReportDoc: simple.doc,
    detailedReport: detailed?.detailedReport ?? null,
    detailedReportDoc: detailed?.detailedReportDoc ?? null,
    deepInsightsReport: deep.text,
    deepInsightsReportDoc: deep.doc,
  });
}

module.exports = {
  DEMO_USER,
  DEMO_READINGS,
  DEMO_ORDERS,
  DEMO_NOTIFICATIONS,
  DEMO_CONSULTATIONS,
};
