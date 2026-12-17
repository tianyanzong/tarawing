'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// The sentences a card gets for a question about love, work or money.
const assert = require('node:assert/strict');
const test = require('node:test');
const { TAROT_TOPICS } = serverRequire('./data/tarotTopics');
const { PLAYING_TOPICS } = serverRequire('./data/playingTopics');
const { LENORMAND_TOPICS } = serverRequire('./data/lenormandTopics');
const { FULL_DECK } = serverRequire('./data/tarotDeck');
const { PLAYING_CARDS_DECK } = serverRequire('./data/playingCardsDeck');
const { LENORMAND_DECK } = serverRequire('./data/lenormandDeck');
const { generateDetailedReport, generateSimpleReport } = serverRequire('./services/reportService');

const TOPICS = ['relationships', 'career', 'money'];
const every = () => [TAROT_TOPICS, PLAYING_TOPICS, LENORMAND_TOPICS]
  .flatMap((table) => Object.values(table).flatMap((card) => TOPICS.flatMap((topic) => card[topic])));

test('every card of every deck has a sentence for each topic', () => {
  assert.equal(every().length, 732);
  for (const { name } of FULL_DECK) {
    for (const topic of TOPICS) assert.equal(TAROT_TOPICS[name]?.[topic]?.length, 2, `${name} ${topic}`);
  }
  for (const [table, deck] of [[PLAYING_TOPICS, PLAYING_CARDS_DECK], [LENORMAND_TOPICS, LENORMAND_DECK]]) {
    for (const { name } of deck) {
      for (const topic of TOPICS) assert.equal(typeof table[name]?.[topic], 'string', `${name} ${topic}`);
    }
  }
});

test('the sentences promise nothing and give no medical, legal or investment advice', () => {
  const sentences = every();
  assert.equal(new Set(sentences).size, sentences.length, 'a sentence is used twice');
  for (const sentence of sentences) {
    assert.doesNotMatch(sentence, /\b(will|won't|shall|guarantee\w*|certain\w*|definitely|diagnos\w*|doctor|invest\w*|stocks?|shares|sue|lawsuit)\b/i, sentence);
    assert.match(sentence, /^[A-Z].{20,130}\.$/, sentence);
  }
});

const drawn = (question, reversed = false, name = 'The Star') => ({
  type: 'tarot',
  question,
  result_basic: { cards: [{ position: 'Draw', card: { name, arcana: 'major', reversed, meaning: 'Base meaning.' } }] },
});

test('a question about love, work or money is answered with that sentence', () => {
  const [up, down] = [0, 1];
  for (const [question, topic] of [['How is my relationship?', 'relationships'], ['How is my job?', 'career'], ['How is my money?', 'money']]) {
    for (const way of [up, down]) {
      const sentence = TAROT_TOPICS['The Star'][topic][way].slice(0, -1);
      for (const generate of [generateSimpleReport, generateDetailedReport]) {
        const report = generate(drawn(question, way === down));
        assert.ok(report.includes(sentence), `${topic}\n${report}`);
        assert.doesNotMatch(report, /Base meaning/);
      }
    }
  }
});

test('other questions, no question and unknown cards keep the base meaning', () => {
  for (const reading of [drawn('Should I move house?'), drawn(null), drawn('How is my job?', false, 'Unlisted')]) {
    assert.match(generateSimpleReport(reading), /Base meaning/);
  }
});

test('playing cards and Lenormand cards speak to the topic too', () => {
  for (const [type, table, name] of [['playing_cards', PLAYING_TOPICS, 'Queen of Clubs'], ['lenormand', LENORMAND_TOPICS, 'Ship']]) {
    const reading = { type, question: 'How is my job?', result_basic: { cards: [{ position: 'Draw', card: { name, meaning: 'Base meaning.' } }] } };
    assert.ok(generateSimpleReport(reading).includes(table[name].career.slice(0, -1)), type);
  }
});
