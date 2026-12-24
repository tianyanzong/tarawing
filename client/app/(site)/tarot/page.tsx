'use client';
import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import CardDrawPanel, { CardDrawResult } from '@/features/draw/components/CardDrawPanel';
import { useCardDraw } from '@/features/draw/useCardDraw';
import SessionForm from '@/features/readings/SessionForm';
import TabHistory from '@/features/readings/TabHistory';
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
  const cards = useCardDraw('tarot', 'The cards would not shuffle. Please try again.');

  useEffect(() => {
    if (retiredLenormandUrl) router.replace('/spreads?type=lenormand_pair');
  }, [retiredLenormandUrl, router]);

  function chooseDeck(key: string) {
    setDraft({ deck: key });
    window.history.replaceState(null, '', `?deck=${key}`);
  }

  function draw() {
    setDraft({ deck });
    cards.draw(deck, question);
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

        <CardDrawPanel
          id="tarot" cards={cards} question={question} onQuestion={(value) => setDraft({ question: value })}
          placeholder="Will I get the job offer next week?" button="Draw" busyButton="Shuffling…" onDraw={draw}
        />
      </SessionForm>
      <CardDrawResult error={cards.error} reading={cards.reading} />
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
