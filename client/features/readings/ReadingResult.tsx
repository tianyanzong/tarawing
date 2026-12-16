import CardDisplay from '@/features/draw/components/CardDisplay';
import ChartResult from '@/features/astrology/ChartResult';
import PairedResult from '@/features/astrology/PairedResult';
import YearResult from '@/features/astrology/YearResult';
import type { ReadingView, SpreadResult, NatalChartResult, SynastryResult, TransitResult, YearResult as Year } from '@/lib/types';

function isChart(basic: unknown): basic is NatalChartResult {
  return !!basic && typeof basic === 'object' && 'sun' in (basic as object);
}
function isSpread(basic: unknown): basic is SpreadResult {
  return !!basic && typeof basic === 'object' && 'cards' in (basic as object);
}

const kindOf = (basic: unknown) => (basic as { kind?: string } | null)?.kind;

function isPaired(basic: unknown): basic is TransitResult | SynastryResult {
  return kindOf(basic) === 'transit' || kindOf(basic) === 'synastry';
}
function isYear(basic: unknown): basic is Year {
  return kindOf(basic) === 'yearly';
}

/** The draw or chart itself, for its owner and for a share link. */
export default function ReadingResult({ result }: { result: ReadingView['resultBasic'] }) {
  return (
    <>
      {isSpread(result) && <CardDisplay cards={result.cards} />}
      {isPaired(result) && <PairedResult result={result} />}
      {isYear(result) && <YearResult result={result} />}
      {isChart(result) && result.planets && <ChartResult chart={result} />}
      {isChart(result) && !result.planets && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 20 }}>
          {result.sun && <span className="tag tag--gold">Sun: {result.sun.sign}</span>}
          {result.moon && <span className="tag tag--gold">Moon: {result.moon.sign}</span>}
          {result.ascendant && <span className="tag tag--gold">Ascendant: {result.ascendant.sign}</span>}
        </div>
      )}
    </>
  );
}
