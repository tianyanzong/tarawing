import Image, { type StaticImageData } from 'next/image';
import horizontalLogo from '@/app/assets/images/logo-horizontal.webp';
// The same pixels as the WebP, in about half the bytes. See docs/ARCHITECTURE_REVIEW.md.
import horizontalLogoAvif from '@/app/assets/images/logo-horizontal.avif';
import squareLogo from '@/app/assets/images/square_icon.webp';
import circularLogo from '@/app/assets/images/round_icon.webp';

export type BrandLogoVariant = 'horizontal' | 'square' | 'circular';

interface Logo {
  src: StaticImageData;
  /** Offered first; `src` is for browsers that cannot show AVIF. */
  avif?: StaticImageData;
  alt: string;
  sizes: string;
  quality: number;
  unoptimized: boolean;
}

const LOGOS: Record<BrandLogoVariant, Logo> = {
  // Both files are sent as they are: re-encoding a smaller copy blurred the wordmark.
  horizontal: {
    src: horizontalLogo,
    avif: horizontalLogoAvif,
    alt: 'Tarawing',
    sizes: '(max-width: 340px) calc(100vw - 40px), (max-width: 760px) 289px, 356px',
    quality: 90,
    unoptimized: true,
  },
  square: {
    src: squareLogo,
    alt: 'Tarawing Admin',
    sizes: '56px',
    quality: 85,
    unoptimized: false,
  },
  circular: {
    src: circularLogo,
    alt: 'Tarawing workspace',
    sizes: '72px',
    quality: 85,
    unoptimized: false,
  },
};

interface BrandLogoProps {
  variant: BrandLogoVariant;
  className?: string;
  priority?: boolean;
  alt?: string;
}

export default function BrandLogo({
  variant,
  className = '',
  priority = false,
  alt,
}: BrandLogoProps) {
  const logo = LOGOS[variant];
  // `priority` would preload `src`, so an AVIF-capable browser would download both.
  const preload = priority && !logo.avif;

  const image = (
    <Image
      src={logo.src}
      alt={alt ?? logo.alt}
      sizes={logo.sizes}
      quality={logo.quality}
      unoptimized={logo.unoptimized}
      priority={preload}
      loading={priority && !preload ? 'eager' : undefined}
      className={`brand-logo brand-logo--${variant}${className ? ` ${className}` : ''}`}
    />
  );
  if (!logo.avif) return image;

  return (
    <picture className="brand-logo-picture">
      <source srcSet={logo.avif.src} type="image/avif" />
      {image}
    </picture>
  );
}
