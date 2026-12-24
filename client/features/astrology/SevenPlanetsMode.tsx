'use client';

import CardDrawPanel, { CardDrawResult } from '@/features/draw/components/CardDrawPanel';
import { useCardDraw } from '@/features/draw/useCardDraw';
import { useDraft } from '@/state/sessionStore';

export default function SevenPlanetsMode() {
  const [{ question }, setDraft] = useDraft('planets');
  const cards = useCardDraw('planets');

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        The bridge between cards and astrology: one Tarot card drawn for each
        of the seven classical planetary domains — Sun, Moon, Mercury, Venus,
        Mars, Jupiter, and Saturn. (7 Tarot cards.)
      </p>
      <CardDrawPanel
        id="planets" cards={cards} question={question} onQuestion={(value) => setDraft({ question: value })}
        placeholder="What should I focus on this year?" button="Deal the Seven Planets" busyButton="Dealing…"
        onDraw={() => cards.draw('seven_planets', question)}
      />
      <CardDrawResult error={cards.error} reading={cards.reading} />
    </>
  );
}
