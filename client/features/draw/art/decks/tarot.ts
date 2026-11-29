// 78 Tarot cards. Reached only through ../load.ts, so it downloads when needed.
import type { StaticImageData } from 'next/image';
import tarot00 from '@/app/assets/images/tarot/00-TheFool.webp';
import tarot01 from '@/app/assets/images/tarot/01-TheMagician.webp';
import tarot02 from '@/app/assets/images/tarot/02-TheHighPriestess.webp';
import tarot03 from '@/app/assets/images/tarot/03-TheEmpress.webp';
import tarot04 from '@/app/assets/images/tarot/04-TheEmperor.webp';
import tarot05 from '@/app/assets/images/tarot/05-TheHierophant.webp';
import tarot06 from '@/app/assets/images/tarot/06-TheLovers.webp';
import tarot07 from '@/app/assets/images/tarot/07-TheChariot.webp';
import tarot08 from '@/app/assets/images/tarot/08-Strength.webp';
import tarot09 from '@/app/assets/images/tarot/09-TheHermit.webp';
import tarot10 from '@/app/assets/images/tarot/10-WheelOfFortune.webp';
import tarot11 from '@/app/assets/images/tarot/11-Justice.webp';
import tarot12 from '@/app/assets/images/tarot/12-TheHangedMan.webp';
import tarot13 from '@/app/assets/images/tarot/13-Death.webp';
import tarot14 from '@/app/assets/images/tarot/14-Temperance.webp';
import tarot15 from '@/app/assets/images/tarot/15-TheDevil.webp';
import tarot16 from '@/app/assets/images/tarot/16-TheTower.webp';
import tarot17 from '@/app/assets/images/tarot/17-TheStar.webp';
import tarot18 from '@/app/assets/images/tarot/18-TheMoon.webp';
import tarot19 from '@/app/assets/images/tarot/19-TheSun.webp';
import tarot20 from '@/app/assets/images/tarot/20-Judgement.webp';
import tarot21 from '@/app/assets/images/tarot/21-TheWorld.webp';
import cups01 from '@/app/assets/images/tarot/Cups01.webp';
import cups02 from '@/app/assets/images/tarot/Cups02.webp';
import cups03 from '@/app/assets/images/tarot/Cups03.webp';
import cups04 from '@/app/assets/images/tarot/Cups04.webp';
import cups05 from '@/app/assets/images/tarot/Cups05.webp';
import cups06 from '@/app/assets/images/tarot/Cups06.webp';
import cups07 from '@/app/assets/images/tarot/Cups07.webp';
import cups08 from '@/app/assets/images/tarot/Cups08.webp';
import cups09 from '@/app/assets/images/tarot/Cups09.webp';
import cups10 from '@/app/assets/images/tarot/Cups10.webp';
import cups11 from '@/app/assets/images/tarot/Cups11.webp';
import cups12 from '@/app/assets/images/tarot/Cups12.webp';
import cups13 from '@/app/assets/images/tarot/Cups13.webp';
import cups14 from '@/app/assets/images/tarot/Cups14.webp';
import pentacles01 from '@/app/assets/images/tarot/Pentacles01.webp';
import pentacles02 from '@/app/assets/images/tarot/Pentacles02.webp';
import pentacles03 from '@/app/assets/images/tarot/Pentacles03.webp';
import pentacles04 from '@/app/assets/images/tarot/Pentacles04.webp';
import pentacles05 from '@/app/assets/images/tarot/Pentacles05.webp';
import pentacles06 from '@/app/assets/images/tarot/Pentacles06.webp';
import pentacles07 from '@/app/assets/images/tarot/Pentacles07.webp';
import pentacles08 from '@/app/assets/images/tarot/Pentacles08.webp';
import pentacles09 from '@/app/assets/images/tarot/Pentacles09.webp';
import pentacles10 from '@/app/assets/images/tarot/Pentacles10.webp';
import pentacles11 from '@/app/assets/images/tarot/Pentacles11.webp';
import pentacles12 from '@/app/assets/images/tarot/Pentacles12.webp';
import pentacles13 from '@/app/assets/images/tarot/Pentacles13.webp';
import pentacles14 from '@/app/assets/images/tarot/Pentacles14.webp';
import swords01 from '@/app/assets/images/tarot/Swords01.webp';
import swords02 from '@/app/assets/images/tarot/Swords02.webp';
import swords03 from '@/app/assets/images/tarot/Swords03.webp';
import swords04 from '@/app/assets/images/tarot/Swords04.webp';
import swords05 from '@/app/assets/images/tarot/Swords05.webp';
import swords06 from '@/app/assets/images/tarot/Swords06.webp';
import swords07 from '@/app/assets/images/tarot/Swords07.webp';
import swords08 from '@/app/assets/images/tarot/Swords08.webp';
import swords09 from '@/app/assets/images/tarot/Swords09.webp';
import swords10 from '@/app/assets/images/tarot/Swords10.webp';
import swords11 from '@/app/assets/images/tarot/Swords11.webp';
import swords12 from '@/app/assets/images/tarot/Swords12.webp';
import swords13 from '@/app/assets/images/tarot/Swords13.webp';
import swords14 from '@/app/assets/images/tarot/Swords14.webp';
import wands01 from '@/app/assets/images/tarot/Wands01.webp';
import wands02 from '@/app/assets/images/tarot/Wands02.webp';
import wands03 from '@/app/assets/images/tarot/Wands03.webp';
import wands04 from '@/app/assets/images/tarot/Wands04.webp';
import wands05 from '@/app/assets/images/tarot/Wands05.webp';
import wands06 from '@/app/assets/images/tarot/Wands06.webp';
import wands07 from '@/app/assets/images/tarot/Wands07.webp';
import wands08 from '@/app/assets/images/tarot/Wands08.webp';
import wands09 from '@/app/assets/images/tarot/Wands09.webp';
import wands10 from '@/app/assets/images/tarot/Wands10.webp';
import wands11 from '@/app/assets/images/tarot/Wands11.webp';
import wands12 from '@/app/assets/images/tarot/Wands12.webp';
import wands13 from '@/app/assets/images/tarot/Wands13.webp';
import wands14 from '@/app/assets/images/tarot/Wands14.webp';

const art: Record<string, StaticImageData> = {
  '00-TheFool': tarot00,
  '01-TheMagician': tarot01,
  '02-TheHighPriestess': tarot02,
  '03-TheEmpress': tarot03,
  '04-TheEmperor': tarot04,
  '05-TheHierophant': tarot05,
  '06-TheLovers': tarot06,
  '07-TheChariot': tarot07,
  '08-Strength': tarot08,
  '09-TheHermit': tarot09,
  '10-WheelOfFortune': tarot10,
  '11-Justice': tarot11,
  '12-TheHangedMan': tarot12,
  '13-Death': tarot13,
  '14-Temperance': tarot14,
  '15-TheDevil': tarot15,
  '16-TheTower': tarot16,
  '17-TheStar': tarot17,
  '18-TheMoon': tarot18,
  '19-TheSun': tarot19,
  '20-Judgement': tarot20,
  '21-TheWorld': tarot21,
  Cups01: cups01,
  Cups02: cups02,
  Cups03: cups03,
  Cups04: cups04,
  Cups05: cups05,
  Cups06: cups06,
  Cups07: cups07,
  Cups08: cups08,
  Cups09: cups09,
  Cups10: cups10,
  Cups11: cups11,
  Cups12: cups12,
  Cups13: cups13,
  Cups14: cups14,
  Pentacles01: pentacles01,
  Pentacles02: pentacles02,
  Pentacles03: pentacles03,
  Pentacles04: pentacles04,
  Pentacles05: pentacles05,
  Pentacles06: pentacles06,
  Pentacles07: pentacles07,
  Pentacles08: pentacles08,
  Pentacles09: pentacles09,
  Pentacles10: pentacles10,
  Pentacles11: pentacles11,
  Pentacles12: pentacles12,
  Pentacles13: pentacles13,
  Pentacles14: pentacles14,
  Swords01: swords01,
  Swords02: swords02,
  Swords03: swords03,
  Swords04: swords04,
  Swords05: swords05,
  Swords06: swords06,
  Swords07: swords07,
  Swords08: swords08,
  Swords09: swords09,
  Swords10: swords10,
  Swords11: swords11,
  Swords12: swords12,
  Swords13: swords13,
  Swords14: swords14,
  Wands01: wands01,
  Wands02: wands02,
  Wands03: wands03,
  Wands04: wands04,
  Wands05: wands05,
  Wands06: wands06,
  Wands07: wands07,
  Wands08: wands08,
  Wands09: wands09,
  Wands10: wands10,
  Wands11: wands11,
  Wands12: wands12,
  Wands13: wands13,
  Wands14: wands14,
};

export default art;
