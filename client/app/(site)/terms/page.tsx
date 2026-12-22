import type { Metadata } from 'next';
// Change this when the terms change; it is not the date the page was built.
const LAST_UPDATED = 'December 22, 2026';

export const metadata: Metadata = { title: 'Terms', description: 'The terms of using Tarawing.' };

export default function TermsPage() {
  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 style={{ fontSize: 32, marginBottom: 8 }}>Terms of Service</h1>
      <p className="form-note" style={{ marginBottom: 30 }}>Last updated: {LAST_UPDATED}</p>

      <div style={{ lineHeight: 1.75, color: 'var(--parchment-dim)', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>1. What Tarawing is</h2>
          <p>Tarawing provides astrology, tarot, and card-based readings for entertainment, reflection, and self-exploration. Readings are generated from astronomical calculations, traditional card meanings, and AI-written interpretation — they are not professional advice of any kind.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>2. Not medical, legal, or financial advice</h2>
          <p>Nothing on Tarawing is a substitute for advice from a qualified doctor, therapist, lawyer, or financial professional. Do not use a reading as the basis for a medical, legal, or financial decision. If you are in crisis, please contact a local emergency service or crisis line rather than relying on this site.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>3. Accounts</h2>
          <p>You are responsible for keeping your login credentials secure and for the accuracy of the birth details and questions you submit. You may delete your saved readings at any time from your dashboard.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>4. Prices and payment</h2>
          <p>Draws, charts and the simple reports are free. Detailed reports are free for the first days of a new account, as shown on the Membership page, and are paid for one by one after that; a detailed report you opened while it was free stays open. A Deep Insights report is a one-time purchase tied to a specific reading, and a consultation is a one-time purchase of a personal answer.</p>
          <p>Prices are shown in US dollars before you pay and are worked out on our servers, including any member discount. You pay by card, where we offer it, or by the other payment methods shown at checkout. A payment made by another method is checked by an administrator before it counts, and what you bought starts only then. A Deep Insights report or a consultation is prepared after your payment is confirmed and reaches you when an administrator has published it. Donations are voluntary and buy nothing.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>5. Memberships, renewal and expiry</h2>
          <p>Advanced and VIP memberships are sold for a month (30 days) or a year (365 days) and give the discounts shown on the Membership page while they run. A period starts when your payment is confirmed. If you buy the same level again while it is running, the new period begins when the current one ends.</p>
          <p>A membership paid by card renews itself at the end of each period at the price then shown, until you cancel it from &ldquo;Manage card subscription&rdquo; on the Membership page. Cancelling stops the next charge; your membership stays until the end of the period you paid for. If a renewal cannot be charged we tell you, and no new period starts until it is paid. A membership paid by another method does not renew; we tell you in the app, and by email where it is set up, about 7 days before it ends, and you buy it again to continue.</p>
          <p>When a membership ends your account returns to the Normal level: member discounts stop, and everything you already bought stays yours. The free trial is offered once for each account, for the length shown on the Membership page. It needs no card, does not turn into a paid membership by itself, and ends on the date shown.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>6. Refunds</h2>
          <p>There is no cooling-off period for change of mind. You can ask for a full refund within 7 days of paying, as long as you have not used what you paid for. For a first payment, that means no report has been generated from it. For a renewal, it means you have not used a paid feature during the renewed period. After 7 days, or once the service has been used, we do not refund for change of mind. To ask, contact support at the address on our FAQ page and give the order number. If a report or consultation was not delivered, or the service was faulty, we will put it right or refund it. Nothing in these terms limits a right you have under consumer law that cannot be excluded.</p>
          <p>When an order is refunded, it no longer counts as paid. A refunded membership ends straight away, and a refunded report or consultation no longer counts as paid. A card payment is refunded to the card it was made with and can take several days to show on your statement; other payments are returned by arrangement with support. A renewal that has already been charged is refunded as a separate order, and refunding one period does not end the others you have paid for.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>7. Acceptable use</h2>
          <p>Don&apos;t use Tarawing to harass, defraud, or make decisions on behalf of someone else without their knowledge. Don&apos;t attempt to scrape, resell, or automate bulk access to readings or card/chart data without permission.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>8. Changes</h2>
          <p>We may update these terms as the product changes. Continued use after an update means you accept the revised terms.</p>
        </section>
        <section>
          <h2 style={{ fontSize: 19, color: 'var(--parchment)', marginBottom: 10 }}>9. Contact</h2>
          <p>Questions about these terms can be sent to the support address listed on our <a href="/faq" style={{ color: 'var(--gold-bright)' }}>FAQ page</a>.</p>
        </section>
      </div>
    </div>
  );
}
