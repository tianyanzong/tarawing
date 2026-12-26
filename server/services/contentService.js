'use strict';
const { db, id, now } = require('../db');
const contentRepo = require('../repositories/content');
const { HttpError } = require('../utils/http');
const { shortCache } = require('../utils/shortCache');
const { recordAuditEvent } = require('./auditService');

const audit = (eventType, message, admin, target) => recordAuditEvent(db, { eventType, message, admin, target });

// Every visit to the library, the FAQ and the sitemap shows these, and they change a few
// times a month. A change made here shows at once.
const KEEP_MS = 60 * 1000;
const articles = shortCache(() => contentRepo.listPublishedArticles(db), KEEP_MS);
const faq = shortCache(() => contentRepo.listPublishedFaq(db), KEEP_MS);

/** What a list shows of each article: not its text. */
const listPublishedArticles = async () => (await articles.recent())
  .map(({ id: articleId, title, slug, category, created_at }) => ({ id: articleId, title, slug, category, created_at }));
const listPublishedFaq = () => faq.recent();
const listArticles = () => contentRepo.listArticles(db);
const listFaq = () => contentRepo.listFaq(db);

async function deleteArticle(articleId, admin) {
  const { rowCount } = await contentRepo.deleteArticle(db, articleId);
  if (!rowCount) throw new HttpError(404, 'Article not found.');
  articles.forget();
  await audit('content.article.delete', 'Deleted an article.', admin, articleId);
}

async function deleteFaq(faqId, admin) {
  const { rowCount } = await contentRepo.deleteFaq(db, faqId);
  if (!rowCount) throw new HttpError(404, 'Question not found.');
  faq.forget();
  await audit('content.faq.delete', 'Deleted an FAQ entry.', admin, faqId);
}

async function getPublishedArticle(slug) {
  const article = (await articles.recent()).find((entry) => entry.slug === slug);
  if (!article) throw new HttpError(404, 'Article not found.');
  return article;
}

/** Updates when an id is supplied, otherwise creates. */
async function saveArticle(article, admin) {
  if (article.id) {
    const { rowCount } = await contentRepo.updateArticle(db, { ...article, at: now() });
    if (!rowCount) throw new HttpError(404, 'Article not found.');
    articles.forget();
    await audit('content.article.save', 'Changed an article.', admin, article.id);
    return { id: article.id, created: false };
  }
  const articleId = id('art');
  await contentRepo.insertArticle(db, { ...article, id: articleId, at: now() });
  articles.forget();
  await audit('content.article.save', 'Added an article.', admin, articleId);
  return { id: articleId, created: true };
}

async function createFaq(entry, admin) {
  const faqId = id('faq');
  await contentRepo.insertFaq(db, { ...entry, id: faqId, at: now() });
  faq.forget();
  await audit('content.faq.create', 'Added an FAQ entry.', admin, faqId);
  return faqId;
}

module.exports = {
  createFaq, deleteArticle, deleteFaq, getPublishedArticle, listArticles, listFaq,
  listPublishedArticles, listPublishedFaq, saveArticle,
};
