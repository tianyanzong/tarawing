import assert from 'node:assert/strict';
import test from 'node:test';
import { codeOfLink } from '../../client/features/coupons/promoLink';

test('a link gives its code in capitals, and nothing that is no code', () => {
  assert.equal(codeOfLink('?promo=xmas5'), 'XMAS5');
  assert.equal(codeOfLink('?utm_source=ig&promo=%20Spring-20%20'), 'SPRING-20');
  for (const search of ['', '?promo=', '?promo=abc', '?promo=<b>hello</b>', `?promo=${'A'.repeat(25)}`, '?code=XMAS5']) {
    assert.equal(codeOfLink(search), null, search);
  }
});
