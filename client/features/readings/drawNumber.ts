// The number a browser gives each draw. When an answer is lost on the way, the draw
// may already be stored: asking again under the same number gives those same cards.
// An open draw is part of the tab's store, so it outlives a reload.
import type { OpenDraw } from '../../state/reducer';

/** Random, version 4. `crypto.randomUUID` is missing on pages without HTTPS. */
function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

/** Also numbers the messages an admin writes. The open draw if this asks for the same, else a new one; the gesture is left out, as it differs at every try. */
export function openDraw(open: OpenDraw | undefined, body: Record<string, unknown>): OpenDraw {
  const of = JSON.stringify({ ...body, entropy: undefined });
  return open?.of === of ? open : { number: uuid(), of };
}

/** `status` is the server's answer, or 0 when none came. Only a clear answer ends the draw. */
export const isSettled = (status: number) => status !== 0 && status < 500;
