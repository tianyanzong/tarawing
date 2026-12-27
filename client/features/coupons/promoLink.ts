// A link that brings a discount code along: any page of the site with `?promo=CODE`.
const PARAMETER = 'promo';
// What the server takes as a code: `createPromotion` in server/schemas/promotions.js.
const CODE = /^[A-Za-z0-9-]{4,24}$/;

export const promoLink = (code: string) => `${window.location.origin}/?${PARAMETER}=${encodeURIComponent(code)}`;

/** The code in the query of an address, or null. */
export function codeOfLink(search: string): string | null {
  const given = new URLSearchParams(search).get(PARAMETER)?.trim() ?? '';
  return CODE.test(given) ? given.toUpperCase() : null;
}
