// 36 Lenormand cards. Reached only through ../load.ts, so it downloads when needed.
import type { StaticImageData } from 'next/image';
import lenormand01 from '@/app/assets/images/lenormand/01_rider.webp';
import lenormand02 from '@/app/assets/images/lenormand/02_clover.webp';
import lenormand03 from '@/app/assets/images/lenormand/03_ship.webp';
import lenormand04 from '@/app/assets/images/lenormand/04_house.webp';
import lenormand05 from '@/app/assets/images/lenormand/05_tree.webp';
import lenormand06 from '@/app/assets/images/lenormand/06_clouds.webp';
import lenormand07 from '@/app/assets/images/lenormand/07_snake.webp';
import lenormand08 from '@/app/assets/images/lenormand/08_coffin.webp';
import lenormand09 from '@/app/assets/images/lenormand/09_bouquet.webp';
import lenormand10 from '@/app/assets/images/lenormand/10_scythe.webp';
import lenormand11 from '@/app/assets/images/lenormand/11_whip.webp';
import lenormand12 from '@/app/assets/images/lenormand/12_birds.webp';
import lenormand13 from '@/app/assets/images/lenormand/13_child.webp';
import lenormand14 from '@/app/assets/images/lenormand/14_fox.webp';
import lenormand15 from '@/app/assets/images/lenormand/15_bear.webp';
import lenormand16 from '@/app/assets/images/lenormand/16_stars.webp';
import lenormand17 from '@/app/assets/images/lenormand/17_stork.webp';
import lenormand18 from '@/app/assets/images/lenormand/18_dog.webp';
import lenormand19 from '@/app/assets/images/lenormand/19_tower.webp';
import lenormand20 from '@/app/assets/images/lenormand/20_garden.webp';
import lenormand21 from '@/app/assets/images/lenormand/21_mountain.webp';
import lenormand22 from '@/app/assets/images/lenormand/22_path.webp';
import lenormand23 from '@/app/assets/images/lenormand/23_mice.webp';
import lenormand24 from '@/app/assets/images/lenormand/24_heart.webp';
import lenormand25 from '@/app/assets/images/lenormand/25_ring.webp';
import lenormand26 from '@/app/assets/images/lenormand/26_book.webp';
import lenormand27 from '@/app/assets/images/lenormand/27_letter.webp';
import lenormand28 from '@/app/assets/images/lenormand/28_man.webp';
import lenormand29 from '@/app/assets/images/lenormand/29_woman.webp';
import lenormand30 from '@/app/assets/images/lenormand/30_lilies.webp';
import lenormand31 from '@/app/assets/images/lenormand/31_sun.webp';
import lenormand32 from '@/app/assets/images/lenormand/32_moon.webp';
import lenormand33 from '@/app/assets/images/lenormand/33_key.webp';
import lenormand34 from '@/app/assets/images/lenormand/34_fish.webp';
import lenormand35 from '@/app/assets/images/lenormand/35_anchor.webp';
import lenormand36 from '@/app/assets/images/lenormand/36_cross.webp';

const art: Record<string, StaticImageData> = {
  '01_rider': lenormand01,
  '02_clover': lenormand02,
  '03_ship': lenormand03,
  '04_house': lenormand04,
  '05_tree': lenormand05,
  '06_clouds': lenormand06,
  '07_snake': lenormand07,
  '08_coffin': lenormand08,
  '09_bouquet': lenormand09,
  '10_scythe': lenormand10,
  '11_whip': lenormand11,
  '12_birds': lenormand12,
  '13_child': lenormand13,
  '14_fox': lenormand14,
  '15_bear': lenormand15,
  '16_stars': lenormand16,
  '17_stork': lenormand17,
  '18_dog': lenormand18,
  '19_tower': lenormand19,
  '20_garden': lenormand20,
  '21_mountain': lenormand21,
  '22_path': lenormand22,
  '23_mice': lenormand23,
  '24_heart': lenormand24,
  '25_ring': lenormand25,
  '26_book': lenormand26,
  '27_letter': lenormand27,
  '28_man': lenormand28,
  '29_woman': lenormand29,
  '30_lilies': lenormand30,
  '31_sun': lenormand31,
  '32_moon': lenormand32,
  '33_key': lenormand33,
  '34_fish': lenormand34,
  '35_anchor': lenormand35,
  '36_cross': lenormand36,
};

export default art;
