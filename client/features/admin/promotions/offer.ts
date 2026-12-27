// What an admin fills in for a code or a coupon, and the request made of it.
import type { ProductKind } from '@/lib/types';

export interface OfferDraft {
  name: string;
  by: 'amount' | 'percent';
  amountCents: number;
  percent: number;
  minCents: number;
  /** Empty: for everything. */
  products: ProductKind[];
  /** Days as the date fields give them; empty means now, and three months. */
  startsOn: string;
  endsOn: string;
}

export const EMPTY_OFFER: OfferDraft = {
  name: '', by: 'amount', amountCents: 500, percent: 20, minCents: 0, products: [], startsOn: '', endsOn: '',
};

/** The last moment of a day where the admin is. */
export const endOfDay = (date: string) => new Date(`${date}T23:59:59.999`).toISOString();

export const offerBody = (draft: OfferDraft) => ({
  name: draft.name.trim(),
  ...(draft.by === 'percent' ? { percentOff: draft.percent } : { amountOffCents: draft.amountCents }),
  minCents: draft.minCents,
  products: draft.products,
  ...(draft.startsOn ? { startsAt: new Date(`${draft.startsOn}T00:00:00`).toISOString() } : {}),
  ...(draft.endsOn ? { endsAt: endOfDay(draft.endsOn) } : {}),
});
