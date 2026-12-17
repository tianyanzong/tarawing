'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

// Rule reports must not claim things the reading does not show, and the free
// report must say more than the cards already on screen.
const assert = require('node:assert/strict');
const test = require('node:test');
const { generateDetailedReport, generateSimpleReport } = serverRequire('./services/reportService');
const astro = serverRequire('./services/astrologyService');
const { drawSpread } = serverRequire('./services/cardService');
const { SPREADS } = serverRequire('./data/spreads');

const BIRTH = {
  birthDate: '1992-03-14', birthTime: '08:25', latitude: 31.23, longitude: 121.47, timeZone: 'Asia/Shanghai',
};
const transit = (question) => ({
  type: 'astrology_transit', question, input_data: BIRTH,
  result_basic: astro.computeTransitChart({ ...BIRTH, transitDate: '2026-12-01' }),
});
const synastry = (question) => ({
  type: 'astrology_synastry', question, input_data: BIRTH,
  result_basic: astro.computeSynastryChart({
    ...BIRTH, name: 'Mei', partner: { name: 'Jun', birthDate: '1989-11-02', birthTime: '21:10', latitude: 39.9, longitude: 116.4 },
  }),
});
/** A chart whose Sun and Moon stand in the given aspect, or in none. */
const natal = (aspect, question = null) => ({
  type: 'astrology_natal', question, input_data: {},
  result_basic: {
    sun: { sign: 'Pisces', degreeInSign: 10 },
    moon: { sign: 'Cancer', degreeInSign: 10 },
    aspects: aspect ? [{ a: 'Sun', b: 'Moon', type: aspect, orb: 1 }] : [],
    caveats: ['No birth time given — positions are for noon.'],
  },
});

const section = (report, heading) => {
  const start = report.indexOf(`${heading}\n`) + heading.length + 1;
  return report.slice(start, report.indexOf('\n\n', start));
};

test('chart reports never speak of a draw or of cards', () => {
  for (const question of [null, 'What should I do?', 'Should I change careers or stay?', 'Is a move the right change?']) {
    for (const reading of [transit(question), synastry(question), natal('trine', question)]) {
      assert.doesNotMatch(generateDetailedReport(reading), /\b(the draw|cards?|spread)\b/i, `${reading.type} / ${question}`);
    }
  }
});

test('a birth chart speaks of tension only when the Sun and Moon are at odds', () => {
  for (const aspect of ['trine', 'sextile', 'conjunction', null]) {
    const report = generateDetailedReport(natal(aspect));
    assert.doesNotMatch(section(report, 'CENTRAL PATTERN'), /tension|competing/i, String(aspect));
    assert.doesNotMatch(section(report, 'DIRECT RESPONSE'), /tension|competing/i, String(aspect));
  }
  for (const aspect of ['square', 'opposition']) {
    assert.match(section(generateDetailedReport(natal(aspect)), 'CENTRAL PATTERN'), /tension/, aspect);
  }
});

test('without a question no question is quoted or implied', () => {
  const readings = [
    transit(null), synastry(null), natal('square'),
    { type: 'holy_triangle', question: null, result_basic: drawSpread('holy_triangle') },
  ];
  for (const reading of readings) {
    const text = `${generateSimpleReport(reading)}\n${generateDetailedReport(reading)}`;
    assert.doesNotMatch(text, /You asked|your question|a question about|What should I understand about this situation/i, reading.type);
  }
});

test('a detailed report does not repeat a sentence', () => {
  const questions = ['How is my relationship?', 'What about my job?', 'And my money?', 'Should I move?', 'Hm?'];
  for (const question of questions) {
    for (const type of Object.keys(SPREADS)) {
      const report = generateDetailedReport({ type, question, result_basic: drawSpread(type) });
      const long = section(report, 'DIRECT RESPONSE').split(/(?<=\.)\s+/).filter((s) => s.length > 50);
      for (const sentence of long) assert.equal(report.split(sentence).length, 2, `${type}: ${sentence}`);
    }
  }
});

test('no card is followed by an empty instruction to apply it', () => {
  const report = generateDetailedReport({ type: 'hexagram', question: 'Q?', result_basic: drawSpread('hexagram') });
  assert.doesNotMatch(report, /as a prompt to ask how its theme applies/);
});

test('synastry names the two people instead of calling both "you"', () => {
  const guidance = section(generateDetailedReport(synastry('How can we talk?')), 'SYNASTRY GUIDANCE');
  assert.doesNotMatch(guidance, /\b(you|your)\b/i, guidance);
  assert.match(guidance, /It links Mei's .+ with Jun's .+\./);
});

test('the free card report explains each position and draws the cards together', () => {
  for (const type of Object.keys(SPREADS)) {
    const reading = { type, question: 'What now?', result_basic: drawSpread(type) };
    const report = generateSimpleReport(reading);
    for (const { position, card } of reading.result_basic.cards) {
      assert.ok(report.includes(`${position}: ${card.name}`), `${type} / ${position}`);
    }
    assert.match(report, /THE BIG PICTURE\n.+/, type);
    assert.match(report, /CARD BY CARD\n.+/, type);
    assert.match(report, /This (position|card) /, type);
  }
});

test('the free report points out reversals and repeated themes', () => {
  const card = (name, extra) => ({ name, meaning: `Meaning of ${name}.`, ...extra });
  const report = generateSimpleReport({
    type: 'holy_triangle', question: null,
    result_basic: {
      cards: [
        { position: 'Past', card: card('The Fool', { arcana: 'major', reversed: true }) },
        { position: 'Present', card: card('The Sun', { arcana: 'major', reversed: false }) },
        { position: 'Future', card: card('Two of Cups', { arcana: 'minor', suit: 'cups', reversed: false }) },
      ],
    },
  });
  assert.match(report, /2 of these 3 cards are major arcana/);
  assert.match(report, /1 card is reversed/);
});

test('the free chart report states its caveats', () => {
  assert.match(generateSimpleReport(natal(null)), /positions are for noon/);
  const reading = synastry(null);
  reading.result_basic.caveats = ['Jun: No birth time given.'];
  assert.match(generateSimpleReport(reading), /Jun: No birth time given\./);
});

test('people who gave no name are not written as "You\'s"', () => {
  const reading = {
    type: 'astrology_synastry', question: null, input_data: BIRTH,
    result_basic: astro.computeSynastryChart({ ...BIRTH, partner: { birthDate: '1989-11-02', birthTime: '21:10', latitude: 39.9, longitude: 116.4 } }),
  };
  const text = `${generateSimpleReport(reading)}\n${generateDetailedReport(reading)}`;
  assert.doesNotMatch(text, /You's/);
  assert.match(text, /Your \w+/);
});

test('no long sentence appears twice anywhere in a detailed card report', () => {
  for (const question of [null, 'How is my relationship?', 'What about my job?', 'And my money?', 'Should I move?']) {
    for (const type of Object.keys(SPREADS)) {
      for (let draw = 0; draw < 5; draw += 1) {
        const report = generateDetailedReport({ type, question, result_basic: drawSpread(type) });
        const sentences = report.split(/(?<=[.?])\s+|\n/).filter((s) => s.length > 50);
        assert.deepEqual(sentences.filter((s, i) => sentences.indexOf(s) !== i), [], type);
      }
    }
  }
});
