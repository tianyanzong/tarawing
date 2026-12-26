// Stands in for the API when the site's own server asks it something, which
// `page.route` cannot answer: it only sees requests made by the browser.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const cardFile = new URL('../../../../server/assets/cards/tarot/17-TheStar.jpg', import.meta.url);
const CARD = `data:image/jpeg;base64,${readFileSync(cardFile).toString('base64')}`;

const ANSWERS = {
  '/api/library': [{ id: 'art_1', slug: 'the-fool', title: 'The Fool sets out', category: 'Tarot, by tarot@example.test' }],
  '/api/library/the-fool': {
    id: 'art_1', slug: 'the-fool', title: 'The Fool sets out', category: 'Tarot', body: 'Every journey starts with a step off the edge. Questions go to library@example.test.',
  },
  '/api/faq': [
    { id: 'faq_1', question: 'Is drawing free?', answer: 'Yes, every draw is free.' },
    { id: 'faq_2', question: 'Do you keep my question?', answer: 'Only in your own history. Write to privacy@example.test.' },
  ],
  '/api/share/shr_cards/picture': {
    type: 'holy_triangle',
    cards: ['The Star', 'The Sun', 'Ten of Pentacles'].map((name, index) => ({
      position: ['Past', 'Present', 'Future'][index], name, reversed: index === 1, image: CARD,
    })),
  },
  '/api/share/shr_seven/picture': {
    type: 'seven_planets',
    cards: Array.from({ length: 7 }, (_, index) => ({ position: `Planet ${index + 1}`, name: 'Ten of Pentacles', reversed: index % 2 === 1, image: CARD })),
  },
  '/api/share/shr_chart/picture': { type: 'astrology_natal', cards: [] },
  '/api/settings': { supportEmail: 'help@example.test' },
};

// A visitor the API has had enough of; other addresses are answered.
const REFUSED = '198.51.100.9';

createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (request.headers['x-forwarded-for'] === REFUSED) {
    response.writeHead(429, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Too many requests.' }));
    return;
  }
  const data = ANSWERS[path];
  const status = data ? 200 : path === '/api/library/gone' || path === '/api/share/shr_gone/picture' ? 404 : 500;
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(data ? { data } : { error: status === 404 ? 'Article not found.' : 'Not part of this test.' }));
}).listen(Number(process.env.PORT), '127.0.0.1');
