import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <span>© {new Date().getFullYear()} Tarawing — for reflection, not certainty.</span>
        <div style={{ display: 'flex', gap: 18 }}>
          <Link href="/faq">FAQ</Link>
          <Link href="/library">Library</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </div>
      </div>
    </footer>
  );
}
