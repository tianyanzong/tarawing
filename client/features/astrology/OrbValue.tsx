import type { ChartAspect } from '@/lib/types';

export const orbText = ({ orb, phase }: Pick<ChartAspect, 'orb' | 'phase'>) => `${orb}°${phase ? `, ${phase}` : ''}`;

/** Explains the two words under a table that uses them. */
export function PhaseNote({ aspects }: { aspects: ChartAspect[] }) {
  if (!aspects.some((aspect) => aspect.phase)) return null;
  return <p className="form-note">Applying: still moving towards the exact angle. Separating: already past it.</p>;
}

/** The orb of an aspect with whether it was closing, for a table cell. */
export default function OrbValue({ aspect: { orb, phase } }: { aspect: ChartAspect }) {
  return <>{orb}°{phase && <> <span className="tag">{phase}</span></>}</>;
}
