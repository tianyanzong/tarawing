'use strict';

const listPublishedArticles = (database) => database.all(
  'SELECT id,title,slug,category,created_at FROM articles WHERE published=true ORDER BY created_at DESC',
);
const findPublishedArticle = (database, slug) => database.one(
  'SELECT * FROM articles WHERE slug=$1 AND published=true', [slug],
);
const listArticles = (database) => database.all('SELECT * FROM articles ORDER BY created_at DESC');

function insertArticle(database, { id, title, slug, category, body, published, at }) {
  return database.run(
    'INSERT INTO articles (id,title,slug,category,body,published,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$7)',
    [id, title, slug, category, body, published, at],
  );
}

function updateArticle(database, { id, title, slug, category, body, published, at }) {
  return database.run(
    'UPDATE articles SET title=$1,slug=$2,category=$3,body=$4,published=$5,updated_at=$6 WHERE id=$7',
    [title, slug, category, body, published, at, id],
  );
}

const deleteArticle = (database, articleId) => database.run('DELETE FROM articles WHERE id=$1', [articleId]);
const listPublishedFaq = (database) => database.all(
  'SELECT id,question,answer,category FROM faq WHERE published=true ORDER BY sort_order ASC',
);
const listFaq = (database) => database.all('SELECT * FROM faq ORDER BY sort_order ASC');

function insertFaq(database, { id, question, answer, category, sortOrder, at }) {
  return database.run(
    'INSERT INTO faq (id,question,answer,category,sort_order,published,created_at) VALUES ($1,$2,$3,$4,$5,true,$6)',
    [id, question, answer, category, sortOrder, at],
  );
}

const deleteFaq = (database, faqId) => database.run('DELETE FROM faq WHERE id=$1', [faqId]);

module.exports = {
  deleteArticle, deleteFaq, findPublishedArticle, insertArticle, insertFaq,
  listArticles, listFaq, listPublishedArticles, listPublishedFaq, updateArticle,
};
