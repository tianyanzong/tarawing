'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  buildDetailedAiPrompt,
  detectQuestionFocus,
  generateDetailedReport,
  generateDetailedReportBundle,
} = serverRequire('./services/reportService');

function cardReading(question) {
  return {
    type: 'holy_triangle',
    question,
    result_basic: {
      spread: 'holy_triangle',
      deck: 'tarot',
      cards: [
        {
          position: 'Past',
          card: {
            name: 'The Hermit',
            meaning: 'Introspection, solitude, and seeking inner guidance.',
            reversed: false,
          },
        },
        {
          position: 'Present',
          card: {
            name: 'Two of Wands',
            meaning: 'A deliberate choice between two possible directions.',
            reversed: true,
          },
        },
        {
          position: 'Future',
          card: {
            name: 'The Sun',
            meaning: 'Clarity, vitality, and visible progress.',
            reversed: false,
          },
        },
      ],
    },
  };
}

test('detects the question focus used for practical guidance', () => {
  assert.equal(detectQuestionFocus('Should I leave my job and start a business?'), 'career');
  assert.equal(detectQuestionFocus('How can I improve communication with my partner?'), 'relationships');
  assert.equal(detectQuestionFocus('Should I choose option A or option B?'), 'decision');
  assert.equal(detectQuestionFocus('What should I notice this week?'), 'general');
  assert.equal(detectQuestionFocus('How do I remove a recurring distraction?'), 'general');
});

test('builds a structured question-specific detailed report', () => {
  const question = 'How can I move this project forward at work?';
  const report = generateDetailedReport(cardReading(question));

  assert.match(report, new RegExp(question.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(report, /DIRECT RESPONSE/);
  assert.match(report, /CENTRAL PATTERN/);
  assert.match(report, /HOW THE CARDS CONNECT/);
  assert.match(report, /PRACTICAL GUIDANCE/);
  assert.match(report, /NEXT 7 DAYS/);
  assert.match(report, /QUESTIONS TO REFLECT ON/);
  assert.match(report, /The Hermit/);
  assert.match(report, /Two of Wands \(reversed\)/);
  assert.ok(report.split(/\s+/).length >= 250);
});

test('the AI prompt carries the question and cards as data', () => {
  const question = 'How can I improve communication with my partner?';
  const bundle = generateDetailedReportBundle(cardReading(question));
  const aiPrompt = buildDetailedAiPrompt(cardReading(question));

  assert.equal(bundle.detailedReport, generateDetailedReport(cardReading(question)));
  assert.deepEqual(Object.keys(bundle), ['detailedReport', 'detailedReportDoc'], 'a report does not write a prompt nobody reads');
  assert.match(aiPrompt, /Deep Insights/);
  assert.match(aiPrompt, /communication with my partner/i);
  assert.match(aiPrompt, /The Hermit/);
  assert.match(aiPrompt, /<reading>/);
  assert.ok(!aiPrompt.includes(bundle.detailedReport), 'the rule report is not fed back to the AI');
  assert.match(aiPrompt, /medical, legal, financial/i);
});

test('builds a detailed astrology report from chart points', () => {
  const report = generateDetailedReport({
    type: 'astrology_natal',
    question: 'What should I understand about my current chapter?',
    result_basic: {
      sun: { sign: 'Aries', degreeInSign: 28.4 },
      moon: { sign: 'Cancer', degreeInSign: 12.7 },
      ascendant: { sign: 'Taurus', degreeInSign: 18.2 },
      caveats: ['Moon position is approximate.'],
      planetsNote: 'Sun, Moon, and Ascendant only.',
    },
  });

  assert.match(report, /Aries Sun/);
  assert.match(report, /Cancer Moon/);
  assert.match(report, /Taurus Ascendant/);
  assert.match(report, /NEXT 7 DAYS/);
  assert.ok(report.split(/\s+/).length >= 220);
});

const { computeNatalChart } = serverRequire('./services/astrologyService');
const { generateSimpleReport } = serverRequire('./services/reportService');

const fullChartReading = {
  type: 'astrology_natal',
  question: 'What should I focus on at work?',
  result_basic: computeNatalChart({
    birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093, timezoneOffsetMinutes: 600,
  }),
};

test('reports and prompts cover planets, houses and aspects', () => {
  const chart = fullChartReading.result_basic;
  const tightest = chart.aspects[0];
  const aspect = `${tightest.a} ${tightest.type} ${tightest.b}`;

  const simple = generateSimpleReport(fullChartReading);
  assert.ok(simple.includes(aspect), simple);

  const { detailedReport } = generateDetailedReportBundle(fullChartReading);
  const aiPrompt = buildDetailedAiPrompt(fullChartReading);
  for (const text of ['Midheaven', 'Mercury in ', 'Pluto in ', 'house ', 'Placidus', aspect]) {
    assert.ok(detailedReport.includes(text), `report is missing ${text}`);
  }
  for (const text of ['- Mercury: ', '- Midheaven: ', 'Placidus', aspect]) {
    assert.ok(aiPrompt.includes(text), `AI prompt is missing ${text}`);
  }
});

test('a chart saved in the old three-point shape still produces every report', () => {
  const reading = {
    type: 'astrology_natal',
    question: null,
    result_basic: {
      sun: { sign: 'Aries', degreeInSign: 28.4 }, moon: { sign: 'Cancer', degreeInSign: 12.7 }, ascendant: null, caveats: [],
    },
  };
  assert.match(generateSimpleReport(reading), /Sun in Aries/);
  assert.match(buildDetailedAiPrompt(reading), /- Moon: Cancer at 12\.7/);
  assert.match(buildDetailedAiPrompt(reading), /- Sun: Aries at 28\.4/);
});

const { SPREADS } = serverRequire('./data/spreads');
const { detailedReportBundleFor } = serverRequire('./services/reportService');

// The approved sentence for every position name the site can deal.
const ROLES = {
  Draw: 'This card is the central lens for the question.',
  Subject: 'This card names what the matter is about.',
  Modifier: 'This card colours or changes the Subject; read the two together as one phrase.',
  Past: 'This position shows what led to the situation.',
  Present: 'This position shows what is active now and can still be worked with.',
  Future: 'This position shows where things are heading from here; it is not settled.',
  'The Querent': 'This card stands for you, the person asking, as you are now.',
  'What Helps': 'This position shows support you can draw on.',
  'What Hinders': 'This position shows the obstacle in the way, which may not be obvious yet.',
  'The Foundation': 'This position shows what the situation rests on.',
  'The Outcome': 'This position shows where things head if the balance of help and hindrance stays as it is.',
  'Internal Influence': 'This position shows what is at work inside you.',
  'External Influence': 'This position shows what acts on the situation from outside.',
  Advice: 'This position suggests what to do; read it as guidance for action, not as an event.',
  'Likely Outcome': 'This position shows where things may lead if you act on the advice.',
  'Root Cause': 'This position shows where the situation began.',
  'Present State': 'This position shows how things stand now.',
  'Hidden Influence': 'This position suggests something not yet in view; treat it as a possibility to check, not an established fact.',
  'What Blocks You': 'This position shows what stands in your way.',
  'What Supports You': 'This position shows a resource you can lean on.',
  'Near Future': 'This position shows what is approaching.',
  'Deeper Lesson': 'This position shows what the situation is asking you to learn.',
  'Ultimate Outcome': 'This position shows the longer-range result the current course points toward; it remains open.',
  'Sun — Core Self': 'This card speaks to your identity and vitality.',
  'Moon — Emotions': 'This card speaks to your feelings and what you need to feel settled.',
  'Mercury — Mind & Communication': 'This card speaks to how you think and talk things through.',
  'Venus — Love & Values': 'This card speaks to what you care for and consider worthwhile.',
  'Mars — Drive & Conflict': 'This card speaks to how you act and where friction shows up.',
  'Jupiter — Growth & Luck': 'This card speaks to where there is room to grow and where opportunity may open.',
  'Saturn — Discipline & Limits': 'This card speaks to your duties, your limits, and where steadiness is asked of you.',
};

const FOCUS = 'work, career, and the project';

/** Cards named A, B, C... in position order, with meanings "Meaning A." and so on. */
function dealt(type, positions = SPREADS[type].positions) {
  return {
    type,
    question: 'How can I move this project forward at work?',
    result_basic: {
      cards: positions.map((position, index) => {
        const name = String.fromCharCode(65 + index);
        return { position, card: { name, meaning: `Meaning ${name}.` } };
      }),
    },
  };
}

const SINGLE_TYPES = ['tarot', 'playing_cards', 'lenormand'];
const everyReading = () => [
  ...Object.keys(SPREADS).map((type) => dealt(type)),
  ...SINGLE_TYPES.map((type) => dealt(type, ['Draw'])),
];

/** The text under one heading of a detailed report. */
function section(report, heading) {
  const start = report.indexOf(`${heading}\n`) + heading.length + 1;
  return report.slice(start, report.indexOf('\n\n', start));
}

const lastLine = (text) => text.split('\n').at(-1);

const LAYOUT_TEXT = {
  lenormand_pair: {
    central: 'These two cards make one phrase: A coloured by B.',
    closing: 'Hold the pair as one phrase and check it against what you already know.',
  },
  holy_triangle: {
    central: `The arc runs from A through B toward C. B marks where you are now. The reading is therefore less about a fixed outcome than about how deliberately you handle that shift in ${FOCUS}.`,
    closing: 'Together, these cards move from A through B toward C — that arc is worth sitting with, and the present card is where you can act.',
  },
  gypsy_cross: {
    central: `A stands for you now, and D is what the situation rests on. The heart of the spread is the balance between B, which helps, and C, which hinders. E shows where things head if that balance does not change. For ${FOCUS}, ask which side of it you can actually strengthen or reduce.`,
    closing: 'Weigh B (what helps) against C (what hinders) first; E shows where things head only while that balance stays as it is.',
  },
  hexagram: {
    central: `The time line runs from A through B to C. D works from inside and E from outside. F is the card to act on, and G shows where that may lead. For ${FOCUS}, turn the advice into one or two actions.`,
    closing: 'Read the line from A through B to C first, then let F (advice) shape what you do before you look to G as the likely outcome.',
  },
  solomon_star: {
    central: `A marks where this began and B how it stands now, with C as a possible influence not yet in view. D stands in the way and E is there to lean on. F is approaching, H remains an open longer result, and G is the thread that joins them. For ${FOCUS}, start with the block and the support.`,
    closing: 'Set D (what blocks you) beside E (what supports you), then let G tie the picture together; H remains open.',
  },
  seven_planets: {
    central: `These cards are not a sequence: each speaks to its own area. A and B describe who you are and what you need; C, D and E, how you think, relate and act; F and G, where to grow and where to hold back. For ${FOCUS}, begin with the area closest to your question.`,
    closing: 'These seven cards are not a sequence: each speaks to its own area of life. Start with the one closest to your question.',
  },
};

const NEUTRAL = {
  central: `Read each card through its position, then consider what they say together. For ${FOCUS}, start with the position closest to your question.`,
  closing: 'Read each card through its position before you act on any single card alone.',
};

const SINGLE_CLOSING = 'Sit with this one a moment before you act on it — a single card is a prompt, not a verdict.';

test('every position of every layout gets its own role sentence', () => {
  for (const reading of everyReading()) {
    const report = generateSimpleReport(reading);
    for (const { position, card } of reading.result_basic.cards) {
      assert.ok(ROLES[position], `no approved sentence for ${position}`);
      const expected = `${position}: ${card.name} — ${card.meaning}\n${ROLES[position]}`;
      assert.ok(report.includes(expected), `${reading.type} / ${position}:\n${report}`);
    }
  }
});

test('each layout has its own central pattern and closing line', () => {
  assert.deepEqual(Object.keys(LAYOUT_TEXT).sort(), Object.keys(SPREADS).sort());
  for (const [type, { central, closing }] of Object.entries(LAYOUT_TEXT)) {
    assert.equal(section(generateDetailedReport(dealt(type)), 'CENTRAL PATTERN'), central, type);
    assert.equal(lastLine(generateSimpleReport(dealt(type))), closing, type);
  }
});

test('a single card is quoted once, without a doubled period', () => {
  for (const type of SINGLE_TYPES) {
    const reading = dealt(type, ['Draw']);
    assert.equal(
      section(generateDetailedReport(reading), 'CENTRAL PATTERN'),
      'A frames this question through "Meaning A." One card is a focus for reflection, not proof that a particular outcome is inevitable.',
    );
    assert.equal(lastLine(generateSimpleReport(reading)), SINGLE_CLOSING);
  }
});

test('only the time-based layouts describe movement from card to card', () => {
  const timed = new Set(['holy_triangle', 'hexagram']);
  for (const reading of everyReading().filter((entry) => !timed.has(entry.type))) {
    const text = `${generateSimpleReport(reading)}\n${generateDetailedReport(reading)}`;
    assert.doesNotMatch(text, /arc runs|move from|time line|foundation that the rest|likely direction|being pushed/i, reading.type);
  }
});

test('layout text picks cards by position and names reversed ones', () => {
  const reading = dealt('gypsy_cross');
  reading.result_basic.cards[2].card.reversed = true;
  reading.result_basic.cards.reverse();
  assert.match(
    section(generateDetailedReport(reading), 'CENTRAL PATTERN'),
    /^A stands for you now, and D is what the situation rests on\. .*between B, which helps, and C \(reversed\), which hinders\. E shows/,
  );
  assert.match(lastLine(generateSimpleReport(reading)), /^Weigh B \(what helps\) against C \(reversed\) \(what hinders\) first; E /);
});

test('a reversed card is read against its position', () => {
  const reading = dealt('solomon_star');
  reading.result_basic.cards[3].card.reversed = true;
  const expected = `${ROLES['What Blocks You']} Because D is reversed, read its theme as delayed, turned inward, or blocked, and ask what that means here.`;
  assert.equal(generateDetailedReport(reading).split('A reversal points to').length, 2);
  const report = generateSimpleReport(reading);
  assert.doesNotMatch(report, /is reversed, read its theme/);
  assert.equal(report.split('A reversal points to').length, 2, expected);
});

test('a reversal is explained once, however many cards are reversed', () => {
  const reading = dealt('hexagram');
  for (const { card } of reading.result_basic.cards) card.reversed = true;
  const report = generateSimpleReport(reading);
  assert.equal(report.split('A reversal points to').length, 2);
  assert.doesNotMatch(report, /is reversed, read its theme/);

  const single = dealt('tarot', ['Draw']);
  single.result_basic.cards[0].card.reversed = true;
  const one = generateSimpleReport(single);
  assert.doesNotMatch(one, /1 card is reversed/);
  assert.equal(one.split('Because A is reversed').length, 2);
});

test('a Lenormand pair is written out as one phrase', () => {
  const reading = dealt('lenormand_pair');
  reading.result_basic.cards[0].card.name = 'Ship';
  reading.result_basic.cards[1].card.name = 'Letter';
  assert.match(generateSimpleReport(reading), /These two cards make one phrase: a journey or distance, in writing\./);
});

test('unrecognised or incomplete positions get neutral wording', () => {
  const readings = [
    dealt('holy_triangle', ['Past', 'Present', 'constructor']),
    dealt('gypsy_cross', SPREADS.gypsy_cross.positions.slice(0, 3)),
    dealt('hexagram', ['Past']),
    dealt('tarot', ['Past', 'Present', 'Future']),
  ];
  for (const reading of readings) {
    assert.equal(section(generateDetailedReport(reading), 'CENTRAL PATTERN'), NEUTRAL.central, reading.type);
    assert.equal(lastLine(generateSimpleReport(reading)), NEUTRAL.closing, reading.type);
  }
  // An unknown position has no role sentence: its card line stands alone.
  assert.match(generateSimpleReport(readings[0]), /constructor: C — Meaning C\.\n\n/);
  assert.match(generateDetailedReport(readings[0]), /Dealt: Past — A; Present — B; constructor — C\./);
});

test('a reading without cards keeps its wording', () => {
  const reading = dealt('holy_triangle', []);
  assert.match(generateDetailedReport(reading), /No card data was available/);
  assert.equal(lastLine(generateSimpleReport(reading)), SINGLE_CLOSING);
});

test('a stored detailed report is returned as saved', () => {
  const stored = { ...dealt('seven_planets'), detailed_report: 'Saved earlier.' };
  assert.deepEqual(detailedReportBundleFor(stored), { detailedReport: 'Saved earlier.', detailedReportDoc: null });
});

const { ZODIAC_TRAITS } = serverRequire('./data/zodiacTraits');

test('a birth chart report words the Sun and Moon in whole sentences for every sign', () => {
  for (const [sign, { trait }] of Object.entries(ZODIAC_TRAITS)) {
    const report = generateDetailedReport({
      type: 'astrology_natal',
      question: 'What should I focus on in my career?',
      result_basic: { sun: { sign, degreeInSign: 1.5 }, moon: { sign, degreeInSign: 2.5 } },
    });
    assert.ok(report.includes(`The chart combines the Sun in ${sign} with the Moon in ${sign}. Read together,`), report);
    assert.ok(report.includes(`${sign} Moon at 2.5° — your emotional style tends to be ${trait}.\n`), report);
    const together = report.split('\n').find((line) => line.startsWith('Sun and Moon together: '));
    assert.match(together, /^Sun and Moon together: [^.]+\. For your \w+ Sun and \w+ Moon, the practical task is to align what you consciously want with what you emotionally need\.$/);
  }
});

test('a Moon sign without a description still reads as a sentence', () => {
  const report = generateDetailedReport({
    type: 'astrology_natal',
    question: null,
    result_basic: { moon: { sign: 'Ophiuchus', degreeInSign: 3 } },
  });
  assert.ok(report.includes('Ophiuchus Moon at 3° — your emotional style tends to be distinctly your own.\n'), report);
});

test('common words for work, love and money are recognised', () => {
  for (const [question, focus] of [
    ['Should I take on the team lead role?', 'career'],
    ['Will my boss notice what I do?', 'career'],
    ['How did the interview go?', 'career'],
    ['Is my business partner right for this?', 'career'],
    ['Does my boyfriend mean it?', 'relationships'],
    ['Should I text my ex?', 'relationships'],
    ['Can I afford this with my savings?', 'money'],
    ['Is the loan a good idea?', 'money'],
    ['What should I notice this week?', 'general'],
    ['How do I explain the next example?', 'general'],
  ]) assert.equal(detectQuestionFocus(question), focus, question);
});

test('the question decides where a card report starts and what it advises', () => {
  for (const type of Object.keys(SPREADS)) {
    const ask = (question) => ({ ...dealt(type), question });
    for (const generate of [generateSimpleReport, generateDetailedReport]) {
      assert.notEqual(generate(ask('How is my relationship?')), generate(ask('How is my job?')), type);
    }
  }
});

test('the free report starts from the cards that matter for the layout', () => {
  assert.match(generateSimpleReport(dealt('holy_triangle')), /^Here's.+\n+THE BIG PICTURE\nFor your question, start with B — Meaning B, and C — Meaning C\./);
  const silent = generateSimpleReport({ ...dealt('holy_triangle'), question: null });
  assert.match(silent, /THE BIG PICTURE\nStart with B — /);
  assert.doesNotMatch(silent, /your question|You asked/i);
});

test('the detailed report connects the cards instead of listing them again', () => {
  for (const reading of everyReading()) {
    const report = generateDetailedReport(reading);
    for (const { position, card } of reading.result_basic.cards) {
      assert.ok(!report.includes(`${position}: ${card.name} — `), `${reading.type} / ${position}`);
    }
    assert.match(report, /HOW THE CARDS CONNECT\nDealt: /, reading.type);
  }
  const report = generateDetailedReport(dealt('solomon_star'));
  assert.match(report, /Block and support: D against E\./);
  assert.match(section(report, 'NEXT 7 DAYS'), /^1\. Lean on E to loosen D\.\n2\. .+\n3\. [^\n]+$/);
});

test('a single reversed card is still explained in the detailed report', () => {
  const reading = dealt('tarot', ['Draw']);
  reading.result_basic.cards[0].card.reversed = true;
  assert.equal(generateDetailedReport(reading).split('Because A is reversed').length, 2);
});

test('a long question full of symbols is quoted as written', () => {
  const question = `Should I (really) take the [lead] role? .*+ ${'x'.repeat(460)}`;
  const reading = { ...dealt('hexagram'), question };
  assert.ok(generateDetailedReport(reading).includes(`You asked: "${question}"`));
  assert.ok(generateSimpleReport(reading).includes(question));
});

test('a card meaning is not said over and over', () => {
  const times = (text, needle) => text.split(needle).length - 1;
  for (const reading of everyReading()) {
    const simple = generateSimpleReport(reading);
    const detailed = generateDetailedReport(reading);
    for (const { card } of reading.result_basic.cards) {
      const meaning = card.meaning.replace(/\.$/, '');
      // Once under its card, and once more when the report starts from it.
      assert.ok(times(simple, meaning) <= 2, `${reading.type} / ${card.name}\n${simple}`);
      // Only a single card is read through its own words again.
      const allowed = reading.result_basic.cards.length === 1 ? 1 : 0;
      assert.equal(times(detailed, meaning), allowed, `${reading.type} / ${card.name}\n${detailed}`);
    }
  }
});

test('everyday phrases are not mistaken for work or money', () => {
  for (const question of ['What should I pay attention to?', 'Where will this lead?', 'What will this lead to?']) {
    assert.equal(detectQuestionFocus(question), 'general', question);
  }
  assert.equal(detectQuestionFocus('Will they pay me on time?'), 'money');
});

test('reports and the AI prompt say whether a contact is closing, and nothing for charts saved without it', () => {
  const { computeTransitChart } = serverRequire('./domain/astrology/transit');
  const result = computeTransitChart({
    birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093, transitDate: '2024-06-21', transitTime: '13:00',
  });
  const reading = { type: 'astrology_transit', question: null, input_data: {}, result_basic: result };
  const [{ a, b, type, orb, phase }] = result.aspects;
  const line = `Transiting ${a} ${type} natal ${b} (orb ${orb}°, ${phase})`;
  assert.match(phase, /^(applying|separating)$/);
  assert.ok(generateDetailedReportBundle(reading).detailedReport.includes(line), line);
  assert.ok(buildDetailedAiPrompt(reading).includes(line));

  const old = { ...reading, result_basic: { ...result, aspects: result.aspects.map(({ phase: _phase, ...rest }) => rest) } };
  const report = generateDetailedReportBundle(old).detailedReport;
  assert.ok(report.includes(`Transiting ${a} ${type} natal ${b} (orb ${orb}°)`));
  assert.doesNotMatch(report, /undefined|null/);
});
