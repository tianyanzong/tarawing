import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-row">
        <span>© {new Date().getFullYear()} Tarawing — for reflection, not certainty.</span>
        <div className="footer-links">
          <Link href="/faq">FAQ</Link>
          <Link href="/library">Library</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </div>
      </div>
    </footer>
  );
}
