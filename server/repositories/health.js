'use strict';

const ping = (database) => database.one('SELECT 1 AS ok');

module.exports = { ping };
