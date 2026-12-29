'use strict';
// The pages a message written by an admin can open. Always a page of this site, chosen from here.
const MESSAGE_PAGES = {
  none: { label: 'No page', link: null },
  home: { label: 'The home page', link: '/' },
  tarot: { label: 'Tarot', link: '/tarot' },
  astrology: { label: 'Astrology', link: '/astrology' },
  membership: { label: 'Membership', link: '/membership' },
  coupons: { label: 'Their coupons', link: '/dashboard?tab=coupons' },
  orders: { label: 'Their orders', link: '/dashboard?tab=orders' },
  questions: { label: 'Their questions', link: '/dashboard?tab=questions' },
  library: { label: 'Library', link: '/library' },
  faq: { label: 'FAQ', link: '/faq' },
};

const listMessagePages = () => Object.entries(MESSAGE_PAGES).map(([key, { label }]) => ({ key, label }));

module.exports = { listMessagePages, MESSAGE_PAGES };
