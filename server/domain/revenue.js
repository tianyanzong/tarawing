'use strict';
/** How much came in is for admins who handle orders; the others see only how many. */
const seesRevenue = (admin) => admin.isSuper || admin.permissions.includes('orders');

module.exports = { seesRevenue };
