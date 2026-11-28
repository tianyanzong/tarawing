/** Pointer samples at which the draw ritual reads as complete. */
export const RITUAL_TARGET = 64;
/** Older samples are dropped beyond this, bounding memory and hashing cost. */
export const MAX_SAMPLES = 512;

export interface EntropyCollector {
  /** Records a pointer position; returns false when the pointer has not moved. */
  add(x: number, y: number, t: number): boolean;
  readonly size: number;
  /** SHA-256 of the gesture and the draw click, or undefined without Web Crypto. */
  digest(drawTime: number): Promise<string | undefined>;
  reset(): void;
}

export function createEntropyCollector(
  // Web Crypto's `subtle` only exists in secure contexts (HTTPS or localhost).
  subtle: SubtleCrypto | null | undefined = globalThis.crypto?.subtle,
): EntropyCollector {
  let samples: Array<[number, number, number]> = [];

  return {
    add(x, y, t) {
      const last = samples[samples.length - 1];
      if (last && last[0] === x && last[1] === y) return false;
      samples.push([x, y, t]);
      if (samples.length > MAX_SAMPLES) samples.shift();
      return true;
    },
    get size() {
      return samples.length;
    },
    async digest(drawTime) {
      if (!subtle) return undefined;
      // Serialised before the first await, so a later reset cannot change it.
      const bytes = new TextEncoder().encode(JSON.stringify({ samples, drawTime }));
      try {
        const hash = await subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
      } catch {
        // The gesture is optional; the draw goes ahead without it.
        return undefined;
      }
    },
    reset() {
      samples = [];
    },
  };
}
