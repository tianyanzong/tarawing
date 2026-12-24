import { NextResponse, type NextRequest } from 'next/server';
import { contentPolicy } from '@/lib/contentPolicy';

/** Gives every page its own nonce. Next.js reads it from the request and puts it on its scripts. */
export function proxy(request: NextRequest) {
  const policy = contentPolicy(btoa(crypto.randomUUID()), {
    development: process.env.NODE_ENV === 'development',
    apiBase: process.env.NEXT_PUBLIC_API_BASE,
  });
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = {
  // Pages only: the API has a policy of its own, and files need none.
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico).*)'],
};
