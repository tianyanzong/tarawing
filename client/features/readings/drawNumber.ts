// The number a browser gives each draw. When an answer is lost on the way, the draw
// may already be stored: asking again under the same number gives those same cards.

interface Unsettled { number: string; of: string }
const unsettled = new Map<string, Unsettled>();

/** Random, version 4. `crypto.randomUUID` is missing on pages without HTTPS. */
function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

/** The number for this request; the gesture is left out, as it differs at every try. */
export function drawNumber(surface: string, epoch: number, body: Record<string, unknown>): string {
  const of = JSON.stringify([epoch, { ...body, entropy: undefined }]);
  const open = unsettled.get(surface);
  if (open?.of === of) return open.number;
  const number = uuid();
  unsettled.set(surface, { number, of });
  return number;
}

/** `status` is the server's answer, or 0 when none came. Only a clear answer ends the draw. */
export function drawEnded(surface: string, status: number) {
  if (status !== 0 && status < 500) unsettled.delete(surface);
}
