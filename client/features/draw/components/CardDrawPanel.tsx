'use client';

import QuestionField from '@/features/readings/QuestionField';
import ReportFlow from '@/features/report/ReportFlow';
import type { CardDraw } from '../useCardDraw';
import CardDisplay from './CardDisplay';
import DrawProofPanel from './DrawProofPanel';
import ShuffleRitual from './ShuffleRitual';

interface CardDrawPanelProps {
  id: string;
  cards: CardDraw;
  question: string;
  onQuestion: (question: string) => void;
  placeholder: string;
  button: string;
  busyButton: string;
  onDraw: () => void;
}

/** The question, the shuffling and the button of every card reading. */
export default function CardDrawPanel({
  id, cards, question, onQuestion, placeholder, button, busyButton, onDraw,
}: CardDrawPanelProps) {
  return (
    <>
      <QuestionField id={`${id}-question`} value={question} onChange={onQuestion} placeholder={placeholder} />
      <ShuffleRitual {...cards.ritual} />
      <button className="btn btn-primary" onClick={onDraw} disabled={cards.loading}>
        {cards.loading ? busyButton : button}
      </button>
    </>
  );
}

/** What was dealt, or why nothing was. */
export function CardDrawResult({ error, reading }: Pick<CardDraw, 'error' | 'reading'>) {
  return (
    <>
      {error && <p className="form-error mt-14">{error}</p>}
      {reading && (
        <>
          <CardDisplay cards={reading.resultBasic.cards} />
          <DrawProofPanel key={`proof-${reading.id}`} {...reading.resultBasic} proof={reading.drawProof} />
          <ReportFlow key={reading.id} readingId={reading.id} />
        </>
      )}
    </>
  );
}
