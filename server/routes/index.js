'use strict';
// Every router declares full /api/... paths and is mounted at the root.
const { Router } = require('express');

const router = Router();
router.use(require('./health'));
router.use(require('./auth'));
router.use(require('./readings'));
router.use(require('./orders'));
router.use(require('./coupons'));
router.use(require('./membership'));
router.use(require('./stripe'));
router.use(require('./notifications'));
router.use(require('./consultations'));
router.use(require('./content'));
router.use(require('./track'));
router.use(require('./admin'));

module.exports = router;
