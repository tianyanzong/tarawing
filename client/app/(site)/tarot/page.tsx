'use client';
import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import CardDisplay from '@/features/draw/components/CardDisplay';
import ReportFlow from '@/features/report/ReportFlow';
import ShuffleRitual from '@/features/draw/components/ShuffleRitual';
import { useDrawEntropy } from '@/features/draw/useDrawEntropy';
import SessionForm from '@/features/readings/SessionForm';
import TabHistory from '@/features/readings/TabHistory';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';

const DECKS = [
  { key: 'tarot', label: 'Tarot Cards', note: 'Deep, archetypal, psychological.' },
  { key: 'playing_cards', label: 'Playing Card Divination', note: 'Fast, grounded, good for yes/no.' },
] as const;
const deckFor = (key: string | null) => DECKS.find((deck) => deck.key === key);

function TarotPageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedDeck = params.get('deck');
  const retiredLenormandUrl = requestedDeck === 'lenormand';
  const [draft, setDraft] = useDraft('tarot');
  // A deck named in the address wins over the one used earlier in this tab.
  const deck = (deckFor(requestedDeck) ?? deckFor(draft.deck) ?? DECKS[0]).key;
  const { question } = draft;
  const { loading, error, reading, request } = useReadingRequest('tarot');

  useEffect(() => {
    if (retiredLenormandUrl) router.replace('/spreads?type=lenormand_pair');
  }, [retiredLenormandUrl, router]);

  const { ritual, collectEntropy } = useDrawEntropy();

  function chooseDeck(key: string) {
    setDraft({ deck: key });
    window.history.replaceState(null, '', `?deck=${key}`);
  }

  function draw() {
    setDraft({ deck });
    request(
      async () => ({ type: deck, question: question || undefined, entropy: await collectEntropy() }),
      'The cards would not shuffle. Please try again.',
    );
  }

  if (retiredLenormandUrl) {
    return <div className="container" style={{ paddingTop: 50 }}><p className="form-note">Opening the Lenormand Pair...</p></div>;
  }

  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 12 }}>Draw a card</h1>
      <p className="form-note" style={{ marginBottom: 30 }}>
        Choose a deck, optionally ask a question, then draw. This is a single-card free
        draw — for a full layout, visit the <Link href="/spreads?type=holy_triangle" style={{ color: 'var(--gold-bright)' }}>Sacred Layout Engine</Link>.
      </p>

      <SessionForm>
        <div className="form-field">
          <label htmlFor="tarot-deck">Deck</label>
          <select id="tarot-deck" value={deck} onChange={(e) => chooseDeck(e.target.value)}>
            {DECKS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
          <span className="form-note">{deckFor(deck)?.note}</span>
        </div>

        <div className="form-field">
          <label htmlFor="tarot-question">Your question (optional)</label>
          <textarea id="tarot-question" rows={3} value={question} onChange={(e) => setDraft({ question: e.target.value })} placeholder="Will I get the job offer next week?" />
        </div>

        <ShuffleRitual {...ritual} />

        <button className="btn btn-primary" onClick={draw} disabled={loading}>
          {loading ? 'Shuffling…' : 'Draw'}
        </button>
      </SessionForm>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {reading && (
        <>
          <CardDisplay cards={reading.resultBasic.cards} />
          <ReportFlow key={reading.id} readingId={reading.id} />
        </>
      )}
      <TabHistory current="tarot" />
    </div>
  );
}

export default function TarotPage() {
  return (
    <Suspense fallback={<div className="container" style={{ paddingTop: 50 }}><p className="form-note">Loading cards...</p></div>}>
      <TarotPageContent />
    </Suspense>
  );
}
