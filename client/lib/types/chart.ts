// Birth charts and what is worked out from them.

export interface ZodiacPoint {
  sign: string;
  degreeInSign: number;
  longitude: number;
  precisionNote?: string;
}

export interface ChartPlanet extends ZodiacPoint {
  body: string;
  house: number | null;
  retrograde?: boolean;
}

export interface ChartTime {
  timeZone: string | null;
  offsetMinutes: number;
  /** Absent on charts saved before it was recorded. */
  utcOffsetSeconds?: number;
  source: 'manual' | 'chosen' | 'birthplace' | 'assumed_utc';
}

/** The Moon's nodes. The planet list holds the mean north node only. */
export interface ChartNodes {
  type: 'mean';
  north: ZodiacPoint;
  south: ZodiacPoint;
  trueNorth: ZodiacPoint;
}

interface HouseCusp extends ZodiacPoint {
  house: number;
}

export type AspectType = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';

export interface ChartAspect {
  a: string;
  b: string;
  type: AspectType;
  orb: number;
  /** Null when it cannot be told; absent on charts saved before it was worked out. */
  phase?: 'applying' | 'separating' | null;
}

export interface NatalChartResult {
  utcDate: string;
  sun: ZodiacPoint;
  moon: ZodiacPoint;
  ascendant: ZodiacPoint | null;
  caveats: string[];
  // Absent on charts saved before planets and houses were calculated.
  time?: ChartTime;
  midheaven?: ZodiacPoint | null;
  planets?: ChartPlanet[];
  nodes?: ChartNodes;
  houses?: {
    system: 'placidus' | 'whole_sign';
    /** True when Placidus has no answer at this latitude. Absent on older charts, where `system` tells. */
    houseSystemFallback?: boolean;
    cusps: HouseCusp[];
  } | null;
  aspects?: ChartAspect[];
  planetsNote?: string;
}

export interface HouseOverlay {
  body: string;
  house: number;
}

export interface TransitResult {
  kind: 'transit';
  natal: NatalChartResult;
  // A shared reading omits the instant and time zone.
  transit: { date: string; utcDate?: string; time?: ChartTime; planets: ChartPlanet[] };
  aspects: ChartAspect[];
  caveats: string[];
}

export interface SynastryResult {
  kind: 'synastry';
  first: { name: string; chart: NatalChartResult };
  second: { name: string; chart: NatalChartResult };
  aspects: ChartAspect[];
  overlays: { firstInSecond: HouseOverlay[] | null; secondInFirst: HouseOverlay[] | null };
  caveats: string[];
}

export interface YearEvent {
  date: string;
  body: string;
  type: AspectType | 'house';
  /** The birth point met; absent for a change of house. */
  point?: string;
  house?: number;
  retrograde: boolean;
}

export interface YearResult {
  kind: 'yearly';
  from: string;
  to: string;
  natal: NatalChartResult;
  events: YearEvent[];
  caveats: string[];
}
