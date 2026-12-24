import type { ReactNode } from 'react';

/**
 * For text made on the server that may hold an email address. Cloudflare replaces addresses in a
 * page and puts them back with a script of its own, which the content policy refuses; React then
 * finds a page other than the one it made. These comments tell Cloudflare to leave the part alone.
 */
export function EmailsAsWritten({ children }: { children: ReactNode }) {
  return (
    <>
      <span hidden dangerouslySetInnerHTML={{ __html: '<!--email_off-->' }} />
      {children}
      <span hidden dangerouslySetInnerHTML={{ __html: '<!--/email_off-->' }} />
    </>
  );
}
