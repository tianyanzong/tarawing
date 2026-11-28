// U+FE0E asks for text rather than emoji presentation, so CSS colors apply.
const text = (symbol: string) => `${symbol}︎`;

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

export const SIGN_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map(text);

const PLANET_SYMBOLS: Record<string, string> = {
  Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂',
  Jupiter: '♃', Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇',
  Chiron: '⚷', 'North Node': '☊',
};

export const planetGlyph = (body: string) => text(PLANET_SYMBOLS[body] ?? body.slice(0, 2));

/** The mean node always moves backwards, so it is not marked. */
export const showsRetrograde = (planet: { body: string; retrograde?: boolean }) => (
  !!planet.retrograde && planet.body !== 'North Node'
);
