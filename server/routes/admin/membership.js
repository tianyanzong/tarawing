'use strict';
// Membership prices, discounts and gifts. Settings live in their own row.
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const membership = require('../../services/membershipService');
const membershipAdmin = require('../../services/membershipAdminService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/membership', requirePerm('settings'), ah(async (_req, res) => {
  res.json({ data: await membershipAdmin.getAdminView() });
}));

router.get('/api/admin/membership/overview', requirePerm('settings'), ah(async (req, res) => {
  res.json({ data: await membership.getOverviewFor(req.admin) });
}));

router.put('/api/admin/membership', requirePerm('settings'), validate(S.membershipSettings), ah(async (req, res) => {
  res.json({ data: await membershipAdmin.saveFromAdmin(req.body, req.admin) });
}));

router.post('/api/admin/users/:id/membership', requirePerm('users'), validate(S.grantMembership), ah(async (req, res) => {
  res.json({ data: await membership.grantByAdmin({ userId: req.params.id, ...req.body }, req.admin) });
}));

module.exports = router;
