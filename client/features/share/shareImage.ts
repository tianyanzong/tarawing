// Draws a card reading as a picture to pass on. It is given only the layout's
// name and the cards, so no question, birth detail or report can end up in it.

export interface PictureCard {
  position: string;
  name: string;
  reversed: boolean;
  src: string;
}

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 40;
const TOP = 190;
const BOTTOM = 1240;
/** Room under each card for its position and name. */
const LABEL = 80;

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error(`Could not load ${src}`));
  image.src = src;
});

const columnsFor = (count: number) => (count <= 3 ? count : count <= 6 ? 3 : 4);

export async function drawShareImage(title: string, cards: PictureCard[]): Promise<Blob> {
  const images = await Promise.all(cards.map((card) => loadImage(card.src)));
  await document.fonts.ready;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const paint = canvas.getContext('2d');
  if (!paint) throw new Error('This browser cannot draw the picture.');

  // The site's own palette and type, so a re-theme carries over.
  const root = getComputedStyle(document.documentElement);
  const colour = (name: string) => root.getPropertyValue(name).trim();
  const family = getComputedStyle(document.body).fontFamily;
  const write = (text: string, x: number, y: number, size: number, tone: string, width = WIDTH - 2 * MARGIN, weight = 400) => {
    paint.font = `${weight} ${size}px ${family}`;
    paint.fillStyle = colour(tone);
    paint.fillText(text, x, y, width);
  };

  paint.fillStyle = colour('--ink');
  paint.fillRect(0, 0, WIDTH, HEIGHT);
  paint.textAlign = 'center';
  write(title, WIDTH / 2, 120, 56, '--parchment', undefined, 700);

  const columns = columnsFor(cards.length);
  const rows = Math.ceil(cards.length / columns);
  const cellWidth = (WIDTH - 2 * MARGIN) / columns;
  const cellHeight = (BOTTOM - TOP) / rows;

  cards.forEach((card, index) => {
    const row = Math.floor(index / columns);
    // A short last row is centred.
    const inRow = Math.min(columns, cards.length - row * columns);
    const centre = WIDTH / 2 + ((index % columns) - (inRow - 1) / 2) * cellWidth;
    const image = images[index];
    const scale = Math.min((cellWidth - 24) / image.width, (cellHeight - LABEL - 16) / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    const block = height + LABEL;
    const top = TOP + row * cellHeight + (cellHeight - block) / 2;

    paint.save();
    paint.translate(centre, top + height / 2);
    if (card.reversed) paint.rotate(Math.PI);
    paint.drawImage(image, -width / 2, -height / 2, width, height);
    paint.restore();

    write(card.position, centre, top + height + 30, 22, '--parchment-dim', cellWidth - 16);
    write(card.reversed ? `${card.name} (reversed)` : card.name, centre, top + height + 62, 26, '--parchment', cellWidth - 16, 700);
  });

  write('tarawing.com', WIDTH / 2, HEIGHT - 50, 32, '--gold-bright');

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not save the picture.'))), 'image/png');
  });
}
