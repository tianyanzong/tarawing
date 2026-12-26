'use strict';
// Every request schema under one name, `S`. Each file beside this one holds a subject.
const account = require('./account');
const admin = require('./admin');
const content = require('./content');
const orders = require('./orders');
const readings = require('./readings');
const settings = require('./settings');

const S = { ...account, ...admin, ...content, ...orders, ...readings, ...settings };

module.exports = { S };
