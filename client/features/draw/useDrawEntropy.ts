'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RITUAL_TARGET, createEntropyCollector, type EntropyCollector } from './entropy/collector';

/** One gesture per draw: collecting the digest also clears the gesture. */
export function useDrawEntropy() {
  const collectorRef = useRef<EntropyCollector | null>(null);
  const [samples, setSamples] = useState(0);
  // Assumed available for the first render; corrected after mount, so the
  // server and client markup match.
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(!!globalThis.crypto?.subtle);
  }, []);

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
