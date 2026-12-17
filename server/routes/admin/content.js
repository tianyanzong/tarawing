'use strict';
// Article and FAQ management.
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const content = require('../../services/contentService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/articles', requirePerm('content'), ah(async (_req, res) => {
  res.json({ data: await content.listArticles() });
}));

router.post('/api/admin/articles', requirePerm('content'), validate(S.articleSave), ah(async (req, res) => {
  const { id, created } = await content.saveArticle(req.body, req.admin);
  res.status(created ? 201 : 200).json({ data: { id } });
}));

router.delete('/api/admin/articles/:id', requirePerm('content'), ah(async (req, res) => {
  await content.deleteArticle(req.params.id, req.admin);
  res.json({ data: { deleted: true } });
}));

router.get('/api/admin/faq', requirePerm('content'), ah(async (_req, res) => {
  res.json({ data: await content.listFaq() });
}));

router.post('/api/admin/faq', requirePerm('content'), validate(S.faqSave), ah(async (req, res) => {
  res.status(201).json({ data: { id: await content.createFaq(req.body, req.admin) } });
}));

router.delete('/api/admin/faq/:id', requirePerm('content'), ah(async (req, res) => {
  await content.deleteFaq(req.params.id, req.admin);
  res.json({ data: { deleted: true } });
}));

module.exports = router;
