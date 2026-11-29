// The three site fonts (all SIL Open Font License 1.1, see docs/FONTS.md).
// next/font downloads them while building and serves them from this site, so no
// visitor request goes to Google and no stylesheet import delays first paint.
import { Fraunces, Inter, Pirata_One } from 'next/font/google';

// Body text is on every page, so only this one is preloaded.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

const fraunces = Fraunces({
  subsets: ['latin'], axes: ['opsz'], display: 'swap', preload: false, variable: '--font-fraunces',
});

const pirataOne = Pirata_One({
  subsets: ['latin'], weight: '400', display: 'swap', preload: false, variable: '--font-pirata',
});

/** Defines the --font-* variables that globals.css builds its font stacks from. */
export const fontVariables = `${inter.variable} ${fraunces.variable} ${pirataOne.variable}`;
