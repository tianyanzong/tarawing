'use strict';
// The first FAQ entries and articles, and corrections to early wording.
const { logger } = require('../../utils/logger');
const { db, id, now } = require('../pool');
const { ARTICLE_SEED, FAQ_SEED } = require('../seed-data');
const { BRAND_NAME, LEGACY_BRAND_NAME } = require('./brand');

async function seedFaq(database = db) {
  const count = await database.one('SELECT COUNT(*)::int AS c FROM faq');
  if (count && count.c > 0) return;
  for (const f of FAQ_SEED) {
    await database.run(
      `INSERT INTO faq (id,question,answer,category,sort_order,published,created_at) VALUES ($1,$2,$3,$4,$5,true,$6)`,
      [id('faq'), f.q, f.a, f.category, f.order, now()]
    );
  }
  logger.info('FAQ seeded', { count: FAQ_SEED.length });
}

async function seedArticles(database = db) {
  const count = await database.one('SELECT COUNT(*)::int AS c FROM articles');
  if (count && count.c > 0) return;
  for (const a of ARTICLE_SEED) {
    await database.run(
      `INSERT INTO articles (id,title,slug,category,body,published,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,true,$6,$6)`,
      [id('art'), a.title, a.slug, a.category, a.body, now()]
    );
  }
  logger.info('Articles seeded', { count: ARTICLE_SEED.length });
}

async function normalizeBrandText(database = db) {
  for (const table of ['faq', 'articles', 'notifications']) {
    const columns = table === 'faq' ? ['question', 'answer']
      : table === 'articles' ? ['title', 'body']
        : ['message'];
    const assignments = columns.map((column) => `${column}=REPLACE(${column},$1,$2)`).join(',');
    const predicate = columns.map((column) => `POSITION($1 IN ${column}) > 0`).join(' OR ');
    await database.run(
      `UPDATE ${table} SET ${assignments} WHERE ${predicate}`,
      [LEGACY_BRAND_NAME, BRAND_NAME],
    );
  }
}

// Replaces answers that were reworded since, only while they are still the untouched seed text.
async function updateLegacyFaq(database = db) {
  const replaced = {
    'Is Tarawing free?': 'Basic readings (Holy Triangle spread, single-card draws, Sun-sign summaries) are free. Detailed interpretations, deeper spreads, and full natal chart reports are unlocked through affordable one-time purchases.',
    'How accurate is the natal chart calculator?': 'Planetary positions are computed with the astronomy-engine library from your exact birth date, time, and location. Accuracy depends on how precise the birth time you enter is — even a few minutes can shift the Ascendant.',
  };
  for (const [question, old] of Object.entries(replaced)) {
    const next = FAQ_SEED.find((f) => f.q === question);
    if (next) await database.run('UPDATE faq SET answer=$1 WHERE question=$2 AND answer=$3', [next.a, question, old]);
  }
}

module.exports = { normalizeBrandText, seedArticles, seedFaq, updateLegacyFaq };
