'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import CardDrawPanel, { CardDrawResult } from '@/features/draw/components/CardDrawPanel';
import { useCardDraw } from '@/features/draw/useCardDraw';
import SessionForm from '@/features/readings/SessionForm';
import TabHistory from '@/features/readings/TabHistory';
import { useDraft } from '@/state/sessionStore';

// Lenormand Pair is first, followed by the geometry-based spreads. Deck is
// fixed per spread (server/domain/readingTypes.js; the server enforces it).
const SPREAD_OPTIONS = [
  {
    key: 'lenormand_pair', label: 'Lenormand Pair', count: 2, deckLabel: 'Lenormand cards',
    blurb: 'A two-card Lenormand line: the first card establishes the subject, and the second modifies it. Best for practical, concrete questions about what is happening and what changes it.',
  },
  {
    key: 'holy_triangle', label: 'Holy Triangle', count: 3, deckLabel: 'Tarot cards',
    blurb: 'Past, Present, Future — a fast, general-purpose read for when you want a quick, clear answer rather than a deep dive.',
  },
  {
    key: 'gypsy_cross', label: 'Gypsy Cross', count: 5, deckLabel: '36-card shortened playing-card deck',
    blurb: 'Ideal for relationship blockages and hidden obstacles. Traditionally dealt from a shortened pack (a standard deck with the 2, 3, 4, and 5 ranks removed), not Tarot.',
  },
  {
    key: 'hexagram', label: 'Hexagram Spread', count: 7, deckLabel: 'Tarot cards',
    blurb: 'Examines a specific problem from every angle — past, present, future, internal and external influence, advice, and likely outcome.',
  },
  {
    key: 'solomon_star', label: 'Star of Solomon', count: 8, deckLabel: 'Tarot cards',
    blurb: 'The supreme spread, for deep spiritual blockages and complex, layered situations. Not a quick read — give it a real question.',
  },
] as const;

const spreadFor = (key: string | null) => SPREAD_OPTIONS.find((spread) => spread.key === key);

function SpreadsPageContent() {
  const params = useSearchParams();
  const [draft, setDraft] = useDraft('spreads');
  // A layout named in the address wins over the one used earlier in this tab.
  const info = spreadFor(params.get('type')) ?? spreadFor(draft.spread) ?? SPREAD_OPTIONS[0];
  const spreadKey = info.key;
  const { question } = draft;
  const cards = useCardDraw('spreads');
  // A result from another layout stays in the history, not under this one.
  const shown = cards.reading?.type === spreadKey ? cards.reading : undefined;

  function changeSpread(key: string) {
    setDraft({ spread: key });
    window.history.replaceState(null, '', `?type=${key}`);
    cards.clear();
  }

  function draw() {
    setDraft({ spread: spreadKey });
    cards.draw(spreadKey, question);
  }

  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 8 }}>The Sacred Layout Engine</h1>
      <p className="form-note" style={{ marginBottom: 30 }}>
        Two-card readings and geometry-based spreads, dealt into fixed positions. Pick a layout below.
      </p>

      <SessionForm>
        <div className="form-field">
          <label htmlFor="spread-type">Spread</label>
          <select id="spread-type" value={spreadKey} onChange={(e) => changeSpread(e.target.value)}>
            {SPREAD_OPTIONS.map((s) => (
              <option key={s.key} value={s.key}>{s.label} ({s.count} cards)</option>
            ))}
          </select>
        </div>

        <div className="panel" style={{ marginBottom: 24 }}>
          <h3 className="heading-tarot" style={{ fontSize: 19, marginBottom: 8 }}>{info.label}</h3>
          <p style={{ color: 'var(--parchment-dim)', lineHeight: 1.6, marginBottom: 10 }}>{info.blurb}</p>
          <span className="tag tag--gold">{info.count} cards</span>{' '}
          <span className="tag">{info.deckLabel}</span>
        </div>

        <CardDrawPanel
          id="spread" cards={cards} question={question} onQuestion={(value) => setDraft({ question: value })}
          placeholder="What do I need to know about this situation?"
          button={`Deal the ${info.label}`} busyButton="Dealing…" onDraw={draw}
        />
      </SessionForm>
      <CardDrawResult error={cards.error} reading={shown} />
      <TabHistory current="spreads" />
    </div>
  );
}

export default function SpreadsPage() {
  return (
    <Suspense fallback={<div className="container" style={{ paddingTop: 50 }}><p className="form-note">Loading layouts...</p></div>}>
      <SpreadsPageContent />
    </Suspense>
  );
}
