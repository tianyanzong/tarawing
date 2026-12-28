import type { Metadata } from 'next';
// Change this when the policy changes; it is not the date the page was built.
const LAST_UPDATED = 'December 28, 2026';

export const metadata: Metadata = { title: 'Privacy', description: 'What Tarawing keeps about you, and why.' };

export default function PrivacyPage() {
  return (
    <div className="container container--narrow page-body">
      <h1 className="page-title page-title--document mb-8">Privacy Policy</h1>
      <p className="form-note mb-30">Last updated: {LAST_UPDATED}</p>

      <div className="article-text article-text--sections">
        <section>
          <h2 className="text-heading">What we collect</h2>
          <p>Account details (name, email, hashed password), the questions and birth details you submit for a reading, and the readings/orders tied to your account. Birth date, time, and place are used only to compute your chart and are stored against your account, never shared or sold. A note you add to a reading about what happened later is visible only to you: it is not shown to our staff on the site, shared through a link or sent to an AI provider. If you choose to share a reading, anyone with its link sees the draw or chart and a short summary, not your question or birth details, until you stop sharing it.</p>
        </section>
        <section>
          <h2 className="text-heading">What we don&apos;t do</h2>
          <p>We don&apos;t sell your data to third parties. We don&apos;t use your birth details or questions for anything beyond generating and storing your own readings.</p>
        </section>
        <section>
          <h2 className="text-heading">AI-generated readings</h2>
          <p>When you request an AI reading, your question, drawn cards, or chart data are sent to our AI provider to generate the interpretation text. This is used only to produce your reading, not to train models on your personal data beyond the provider&apos;s standard API terms.</p>
        </section>
        <section>
          <h2 className="text-heading">Payments</h2>
          <p>For every order we keep what you bought, the amount, the payment method and the payment status. The payment methods on offer are shown when you pay.</p>
          <p className="mt-10">If you pay with a QR code, you pay in the app of your bank or payment provider, and a person on our staff checks that the payment arrived.</p>
          <p className="mt-10">If you pay by card, you enter the card on a page run by Stripe, our card payment provider. We never see or store your card number. We send Stripe your email address, the kind of product, the amount and our order number, but not your question, birth details or reading. We keep the numbers Stripe gives the payment and your customer record, so that we can confirm, renew or refund it. A membership paid by card renews until you cancel it. When you delete your account, we also delete your customer record at Stripe; Stripe may keep records of past payments under its own privacy policy.</p>
        </section>
        <section>
          <h2 className="text-heading">Coupons and invitations</h2>
          <p>We keep the coupons in your account and which order used a discount code, so that each is used only as often as it may be and we can see which offers work. If you open an account with a friend&apos;s invitation link, we keep that they invited you. Your friend sees that somebody joined, on which day, and whether a coupon was given for it: not your name, your email or what you bought. Our staff can see who invited whom.</p>
          <p className="mt-10">When either of you deletes the account, that link between you is deleted. Coupons no payment used are deleted with the account; one that a payment used is kept for our accounts without your name. Your coupons and invitations are included when you download your data.</p>
        </section>
        <section>
          <h2 className="text-heading">Refund requests</h2>
          <p>When you ask for a refund, we keep the order it is about, the reason you write (you can leave it out), whether the order fitted our refund rule at that moment, the dates, and our answer. Our staff who handle orders read it to decide. If your reason suggests that you may be in danger, we show you where to find help and do not keep what you wrote.</p>
          <p className="mt-10">A request is deleted two years after it was answered or you withdrew it, or earlier if you delete your account. It is included when you download your data.</p>
        </section>
        <section>
          <h2 className="text-heading">Your controls</h2>
          <p>From your dashboard you can delete any saved reading, download a copy of your data, or delete your account. Deleting the account removes your readings and messages; records of payments are kept for our accounts without your name or email. While a payment is being checked, a paid report is still to come, or a refund request is open, the account cannot be deleted.</p>
          <p className="mt-10">A reading made without signing in, and not saved to an account, is deleted after 90 days.</p>
        </section>
        <section>
          <h2 className="text-heading">Visit statistics</h2>
          <p>To see how the site is used, Tarawing counts page views. Each view records the page (never the id in a reading&apos;s address), the site you came from, whether you used a phone, tablet or computer, and whether you were signed in. Your IP address and browser details are not stored: they are turned into a one-day code that cannot be followed from one day to the next. Individual views are deleted after 30 days and only daily totals remain. Visitors whose browser sends Do Not Track or Global Privacy Control are not counted.</p>
        </section>
        <section>
          <h2 className="text-heading">Cookies & sessions</h2>
          <p>A cookie keeps you signed in; it is needed for that and used for nothing else. We don&apos;t use third-party advertising trackers.</p>
          <p className="mt-10">For each sign-in we keep the kind of browser and device (such as Chrome on Windows), when you signed in and when it was last used, so that you can see where you are signed in and end it. We do not keep an IP address with it. It is deleted when you sign out, with your account, or 30 days after you signed in, and is included when you download your data.</p>
          <p className="mt-10">What you type into the reading forms (including birth details), the readings you make and any free report shown without an account, and the code of an invitation or discount link you opened, are also kept in this browser tab, so a refresh does not lose them. They are removed when you close the tab or sign out; reopening a closed tab can bring them back.</p>
        </section>
        <section>
          <h2 className="text-heading">Changes</h2>
          <p>We may update this policy as the product changes. Material changes will be reflected here with an updated date.</p>
        </section>
      </div>
    </div>
  );
}
