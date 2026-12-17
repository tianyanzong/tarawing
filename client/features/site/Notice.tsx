import Link from 'next/link';

/** A dead end explained, with a way on. */
export default function Notice({ title, message, children }: {
  title: string;
  message: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="container container--narrow notice">
      <h1 className="heading-tarot notice__title">{title}</h1>
      <p className="form-note notice__message">{message}</p>
      <div className="notice__actions">
        {children}
        <Link href="/" className="btn btn-ghost">Back to the home page</Link>
      </div>
    </div>
  );
}
