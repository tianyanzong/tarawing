// Playing cards and both jokers. Reached only through ../load.ts, so it downloads when needed.
import type { StaticImageData } from 'next/image';
import twoClubs from '@/app/assets/images/playing/2_of_clubs.webp';
import twoDiamonds from '@/app/assets/images/playing/2_of_diamonds.webp';
import twoHearts from '@/app/assets/images/playing/2_of_hearts.webp';
import twoSpades from '@/app/assets/images/playing/2_of_spades.webp';
import threeClubs from '@/app/assets/images/playing/3_of_clubs.webp';
import threeDiamonds from '@/app/assets/images/playing/3_of_diamonds.webp';
import threeHearts from '@/app/assets/images/playing/3_of_hearts.webp';
import threeSpades from '@/app/assets/images/playing/3_of_spades.webp';
import fourClubs from '@/app/assets/images/playing/4_of_clubs.webp';
import fourDiamonds from '@/app/assets/images/playing/4_of_diamonds.webp';
import fourHearts from '@/app/assets/images/playing/4_of_hearts.webp';
import fourSpades from '@/app/assets/images/playing/4_of_spades.webp';
import fiveClubs from '@/app/assets/images/playing/5_of_clubs.webp';
import fiveDiamonds from '@/app/assets/images/playing/5_of_diamonds.webp';
import fiveHearts from '@/app/assets/images/playing/5_of_hearts.webp';
import fiveSpades from '@/app/assets/images/playing/5_of_spades.webp';
import sixClubs from '@/app/assets/images/playing/6_of_clubs.webp';
import sixDiamonds from '@/app/assets/images/playing/6_of_diamonds.webp';
import sixHearts from '@/app/assets/images/playing/6_of_hearts.webp';
import sixSpades from '@/app/assets/images/playing/6_of_spades.webp';
import sevenClubs from '@/app/assets/images/playing/7_of_clubs.webp';
import sevenDiamonds from '@/app/assets/images/playing/7_of_diamonds.webp';
import sevenHearts from '@/app/assets/images/playing/7_of_hearts.webp';
import sevenSpades from '@/app/assets/images/playing/7_of_spades.webp';
import eightClubs from '@/app/assets/images/playing/8_of_clubs.webp';
import eightDiamonds from '@/app/assets/images/playing/8_of_diamonds.webp';
import eightHearts from '@/app/assets/images/playing/8_of_hearts.webp';
import eightSpades from '@/app/assets/images/playing/8_of_spades.webp';
import nineClubs from '@/app/assets/images/playing/9_of_clubs.webp';
import nineDiamonds from '@/app/assets/images/playing/9_of_diamonds.webp';
import nineHearts from '@/app/assets/images/playing/9_of_hearts.webp';
import nineSpades from '@/app/assets/images/playing/9_of_spades.webp';
import tenClubs from '@/app/assets/images/playing/10_of_clubs.webp';
import tenDiamonds from '@/app/assets/images/playing/10_of_diamonds.webp';
import tenHearts from '@/app/assets/images/playing/10_of_hearts.webp';
import tenSpades from '@/app/assets/images/playing/10_of_spades.webp';
import aceClubs from '@/app/assets/images/playing/ace_of_clubs.webp';
import aceDiamonds from '@/app/assets/images/playing/ace_of_diamonds.webp';
import aceHearts from '@/app/assets/images/playing/ace_of_hearts.webp';
import aceSpades from '@/app/assets/images/playing/ace_of_spades.webp';
import jackClubs from '@/app/assets/images/playing/jack_of_clubs.webp';
import jackDiamonds from '@/app/assets/images/playing/jack_of_diamonds.webp';
import jackHearts from '@/app/assets/images/playing/jack_of_hearts.webp';
import jackSpades from '@/app/assets/images/playing/jack_of_spades.webp';
import queenClubs from '@/app/assets/images/playing/queen_of_clubs.webp';
import queenDiamonds from '@/app/assets/images/playing/queen_of_diamonds.webp';
import queenHearts from '@/app/assets/images/playing/queen_of_hearts.webp';
import queenSpades from '@/app/assets/images/playing/queen_of_spades.webp';
import kingClubs from '@/app/assets/images/playing/king_of_clubs.webp';
import kingDiamonds from '@/app/assets/images/playing/king_of_diamonds.webp';
import kingHearts from '@/app/assets/images/playing/king_of_hearts.webp';
import kingSpades from '@/app/assets/images/playing/king_of_spades.webp';
import jokerBlack from '@/app/assets/images/playing/joker_black.webp';
import jokerRed from '@/app/assets/images/playing/joker_red.webp';

const art: Record<string, StaticImageData> = {
  '2_of_clubs': twoClubs,
  '2_of_diamonds': twoDiamonds,
  '2_of_hearts': twoHearts,
  '2_of_spades': twoSpades,
  '3_of_clubs': threeClubs,
  '3_of_diamonds': threeDiamonds,
  '3_of_hearts': threeHearts,
  '3_of_spades': threeSpades,
  '4_of_clubs': fourClubs,
  '4_of_diamonds': fourDiamonds,
  '4_of_hearts': fourHearts,
  '4_of_spades': fourSpades,
  '5_of_clubs': fiveClubs,
  '5_of_diamonds': fiveDiamonds,
  '5_of_hearts': fiveHearts,
  '5_of_spades': fiveSpades,
  '6_of_clubs': sixClubs,
  '6_of_diamonds': sixDiamonds,
  '6_of_hearts': sixHearts,
  '6_of_spades': sixSpades,
  '7_of_clubs': sevenClubs,
  '7_of_diamonds': sevenDiamonds,
  '7_of_hearts': sevenHearts,
  '7_of_spades': sevenSpades,
  '8_of_clubs': eightClubs,
  '8_of_diamonds': eightDiamonds,
  '8_of_hearts': eightHearts,
  '8_of_spades': eightSpades,
  '9_of_clubs': nineClubs,
  '9_of_diamonds': nineDiamonds,
  '9_of_hearts': nineHearts,
  '9_of_spades': nineSpades,
  '10_of_clubs': tenClubs,
  '10_of_diamonds': tenDiamonds,
  '10_of_hearts': tenHearts,
  '10_of_spades': tenSpades,
  ace_of_clubs: aceClubs,
  ace_of_diamonds: aceDiamonds,
  ace_of_hearts: aceHearts,
  ace_of_spades: aceSpades,
  jack_of_clubs: jackClubs,
  jack_of_diamonds: jackDiamonds,
  jack_of_hearts: jackHearts,
  jack_of_spades: jackSpades,
  queen_of_clubs: queenClubs,
  queen_of_diamonds: queenDiamonds,
  queen_of_hearts: queenHearts,
  queen_of_spades: queenSpades,
  king_of_clubs: kingClubs,
  king_of_diamonds: kingDiamonds,
  king_of_hearts: kingHearts,
  king_of_spades: kingSpades,
  joker_black: jokerBlack,
  joker_red: jokerRed,
};

export default art;
