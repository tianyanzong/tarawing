# Fonts

## What the site loads

`client/app/fonts.ts` loads three fonts through `next/font/google`:

| Font | Used for | Preloaded | License |
|---|---|---|---|
| Inter | body text, buttons, forms | yes | SIL OFL 1.1 |
| Fraunces | headings (upright only, with optical size) | no | SIL OFL 1.1 |
| Pirata One | tarot card names, spread and astrology headings, sign labels | no | SIL OFL 1.1 |

The build downloads the files from Google Fonts and serves them from this site,
so visitors make no request to Google and no stylesheet import delays the first
paint. **A build therefore needs network access to `fonts.googleapis.com` and
`fonts.gstatic.com`.** If it has none, the production build fails; the automatic
deployment then keeps the previous release.

`fonts.ts` defines `--font-inter`, `--font-fraunces` and `--font-pirata`;
`globals.css` builds `--sans`, `--serif` and `--font-tarot` from them. The
italic of Fraunces is not loaded; add `style: ['normal', 'italic']` if a design
needs it.

## The font for PDF reports

The server's PDF export uses `pdfkit`'s built-in Helvetica. Text with any
character Helvetica lacks is set in
`server/assets/fonts/NotoSansSC-Regular.otf` (Noto Sans SC, release Sans2.004 of
[notofonts/noto-cjk](https://github.com/notofonts/noto-cjk), SIL OFL 1.1; the
licence is beside it in `OFL.txt`). It is read once when the server starts and
only the glyphs used are embedded in each PDF. There is no bold file, so titles
in that font are regular weight.

The chart wheel in a chart PDF needs the signs of the zodiac and the planets,
which Noto Sans SC lacks. They are set in
`server/assets/fonts/NotoSansSymbols-Regular.ttf` (Noto Sans Symbols from
[notofonts/symbols](https://github.com/notofonts/symbols), SIL OFL 1.1; the licence
is beside it in `OFL-NotoSansSymbols.txt`). It has every sign used except the Sun
(☉), which comes from Noto Sans SC, and ℞, which the wheel writes as a small R.

## The display font for cards

`--font-tarot` is the display font:

```css
--font-tarot: var(--font-pirata), var(--serif);
```

[Pirata One](https://fonts.google.com/specimen/Pirata+One) is what renders. The
two alternatives below are not bundled.

## Basteleur — free, but self-hosted

[Basteleur](https://velvetyne.fr/fonts/basteleur/) is a genuine free/open
font from **Velvetyne Type Foundry**, explicitly designed around Tarot de
Marseille imagery — a very on-brand pick. It's released under a libre
license (credit the designer and foundry when you use it), but it is not
distributed through Google Fonts, so its files have to be added:

1. Download it from velvetyne.fr/fonts/basteleur (or their GitLab).
2. Put `Basteleur-Bold.woff2` and `Basteleur-Heavy.woff2` beside
   `client/app/fonts.ts` (for example in `client/app/fonts/`).
3. Load them there with `next/font/local`, add its variable to `fontVariables`,
   and put it before `var(--font-pirata)` in `--font-tarot`.

No files are bundled in this repo, and empty `@font-face` declarations are
deliberately avoided because they make the browser request nonexistent
files on every page load.

## Tarotheque — could not verify a free license

I could not confirm "Tarotheque" is freely licensed — it reads as a
commercial display font. I didn't want to silently bundle or hotlink
something that might not be legally clear, so it is never shipped:

- If you have a legitimate license for Tarotheque, load your files with
  `next/font/local` in the same way and put it first in `--font-tarot`.
- It is not referenced until those licensed files actually exist, so the
  current build makes no request for it.
