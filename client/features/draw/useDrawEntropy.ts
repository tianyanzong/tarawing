'use client';

import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { RITUAL_TARGET, createEntropyCollector, type EntropyCollector } from './entropy/collector';

const neverChanges = () => () => {};

/** One gesture per draw: collecting the digest also clears the gesture. */
export function useDrawEntropy() {
  const collectorRef = useRef<EntropyCollector | null>(null);
  const [samples, setSamples] = useState(0);
  // The server assumes it is available, so its markup and the first of the client match.
  const supported = useSyncExternalStore(neverChanges, () => !!globalThis.crypto?.subtle, () => true);

  const collector = () => (collectorRef.current ??= createEntropyCollector());

  const onSample = useCallback((x: number, y: number, t: number) => {
    const current = collector();
    if (current.add(x, y, t)) setSamples(Math.min(current.size, RITUAL_TARGET));
  }, []);

  const collectEntropy = useCallback(() => {
    const current = collector();
    const digest = current.digest(performance.now());
    current.reset();
    setSamples(0);
    return digest;
  }, []);

  return { ritual: { supported, progress: samples / RITUAL_TARGET, onSample }, collectEntropy };
}
