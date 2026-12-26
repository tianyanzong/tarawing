'use strict';
// A reading's status records how its detailed report was opened. The paid
// statuses remain for orders made while it was not free.
const { DETAIL_TOBEPAID } = require('./orderStatus');

const DETAIL_UNPAID = 'detail_unpaid';
const DETAIL_PAID = 'detail_paid';
/** The owner may read the detailed report. */
const DETAIL_OPEN_STATUSES = [DETAIL_UNPAID, DETAIL_TOBEPAID, DETAIL_PAID, 'detail_unlocked'];
/** For SQL: `status IN ${DETAIL_OPEN_SQL}`. The values are constants, never input. */
const DETAIL_OPEN_SQL = `(${DETAIL_OPEN_STATUSES.map((status) => `'${status}'`).join(',')})`;

module.exports = { DETAIL_OPEN_SQL, DETAIL_OPEN_STATUSES, DETAIL_PAID, DETAIL_UNPAID };
