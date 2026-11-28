'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');
const { getPaymentMethodById } = serverRequire('./services/paymentService');

function databaseWith(methods) {
  return {
    one: async () => ({
      value: {
        paymentMethods: methods,
      },
    }),
  };
}

test('returns only an enabled QR payment method', async () => {
  const method = {
    id: 'pm_paypal',
    name: 'PayPal',
    enabled: true,
    qrImage: 'data:image/png;base64,iVBORw0KGgo=',
    order: 0,
  };
  const found = await getPaymentMethodById(databaseWith([method]), method.id);
  const disabled = await getPaymentMethodById(databaseWith([{ ...method, enabled: false }]), method.id);

  assert.deepEqual(found, method);
  assert.equal(disabled, null);
});
