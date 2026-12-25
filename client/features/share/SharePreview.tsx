import { typeLabel } from '@/lib/labels';
import type { SharedPicture } from '@/lib/types';
import { PREVIEW_COLOURS as colour } from './previewColours';

export const PREVIEW_SIZE = { width: 1200, height: 630 };
const MARGIN = 60;
const GAP = 24;
/** The card pictures are 162 by 243. */
const CARD_RATIO = 243 / 162;
const LARGEST_CARD = 190;

/** The picture beside a share link. It is given no question, report or birth detail, so none can end up in it. */
export default function SharePreview({ picture }: { picture: SharedPicture | null }) {
  const cards = picture?.cards ?? [];
  const room = PREVIEW_SIZE.width - 2 * MARGIN - (cards.length - 1) * GAP;
  const width = Math.floor(Math.min(LARGEST_CARD, room / Math.max(1, cards.length)));

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', background: colour.ink, color: colour.parchment }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: cards.length ? 52 : 84 }}>{picture ? typeLabel(picture.type) : 'Tarawing'}</div>
        {!cards.length && <div style={{ marginTop: 20, fontSize: 36, color: colour['parchment-dim'] }}>A shared reading</div>}
        {!!cards.length && (
          <div style={{ marginTop: 28, display: 'flex', alignItems: 'flex-start', gap: GAP }}>
            {cards.map((card, index) => (
              <div key={index} style={{ width, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
                <img
                  alt=""
                  src={card.image}
                  width={width}
                  height={Math.round(width * CARD_RATIO)}
                  style={{ borderRadius: 6, transform: `rotate(${card.reversed ? 180 : 0}deg)` }}
                />
                <div style={{ marginTop: 12, fontSize: 18, color: colour['parchment-dim'] }}>{card.position}</div>
                <div style={{ marginTop: 2, fontSize: 21 }}>{card.reversed ? `${card.name} (reversed)` : card.name}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div style={{ width: '100%', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', background: colour.coral, fontSize: 28 }}>
        tarawing.com
      </div>
    </div>
  );
}
