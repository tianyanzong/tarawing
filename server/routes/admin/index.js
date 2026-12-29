'use strict';
// Guards stay on each route, so unmatched /api/admin paths still answer 404.
const { Router } = require('express');

const router = Router();
router.use(require('./accounts'));
router.use(require('./overview'));
router.use(require('./users'));
router.use(require('./messages'));
router.use(require('./membership'));
router.use(require('./promotions'));
router.use(require('./stripe'));
router.use(require('./orders'));
router.use(require('./readings'));
router.use(require('./consultations'));
router.use(require('./settings'));
router.use(require('./content'));
router.use(require('./visitors'));

module.exports = router;
