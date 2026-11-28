'use strict';
const { db, id, now } = require('../db');
const contentRepo = require('../repositories/content');
const { HttpError } = require('../utils/http');

const listPublishedArticles = () => contentRepo.listPublishedArticles(db);
const listPublishedFaq = () => contentRepo.listPublishedFaq(db);
const listArticles = () => contentRepo.listArticles(db);
const listFaq = () => contentRepo.listFaq(db);
const deleteArticle = (articleId) => contentRepo.deleteArticle(db, articleId);
const deleteFaq = (faqId) => contentRepo.deleteFaq(db, faqId);

async function getPublishedArticle(slug) {
  const article = await contentRepo.findPublishedArticle(db, slug);
  if (!article) throw new HttpError(404, 'Article not found.');
  return article;
}

/** Updates when an id is supplied, otherwise creates. */
async function saveArticle(article) {
  if (article.id) {
    await contentRepo.updateArticle(db, { ...article, at: now() });
    return { id: article.id, created: false };
  }
  const articleId = id('art');
  await contentRepo.insertArticle(db, { ...article, id: articleId, at: now() });
  return { id: articleId, created: true };
}

async function createFaq(entry) {
  const faqId = id('faq');
  await contentRepo.insertFaq(db, { ...entry, id: faqId, at: now() });
  return faqId;
}

module.exports = {
  createFaq, deleteArticle, deleteFaq, getPublishedArticle, listArticles, listFaq,
  listPublishedArticles, listPublishedFaq, saveArticle,
};
