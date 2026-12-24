import { EmailsAsWritten } from '@/features/site/EmailsAsWritten';
import { serverGet, serverLoad } from '@/lib/api';
import type { FaqItem } from '@/lib/types';

// Admins edit the questions at any time, and the API is not there while the site is built.
export const dynamic = 'force-dynamic';

export default async function FaqPage() {
  const [faqs, settings] = await Promise.all([
    serverLoad<FaqItem[]>('/api/faq'),
    serverGet<{ supportEmail?: string }>('/api/settings'),
  ]);
  const supportEmail = settings?.supportEmail;

  return (
    <EmailsAsWritten>
      <div className="container container--narrow page-body">
        <h1 style={{ fontSize: 34, marginBottom: 30 }}>Frequently asked questions</h1>
        <div className="faq-list">
          {faqs?.map((f) => (
            // One name for all of them, so opening one closes the last.
            <details key={f.id} name="faq">
              <summary>{f.question}</summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </div>
        {supportEmail && (
          <p className="form-note" style={{ marginTop: 24 }}>
            Contact us: <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        )}
      </div>
    </EmailsAsWritten>
  );
}
