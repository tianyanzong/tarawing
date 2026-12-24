# Divination skills

One skill for every Tarawing reading type: how to read it, then where it lives in the code. 中文版：[README.zh-CN.md](README.zh-CN.md).

| Method | Type | Skill |
|---|---|---|
| Tarot single card | `tarot` | [English](tarot-draw/SKILL.md) · [中文](tarot-draw/SKILL.zh-CN.md) |
| Playing card single draw | `playing_cards` | [English](playing-cards-draw/SKILL.md) · [中文](playing-cards-draw/SKILL.zh-CN.md) |
| Lenormand Pair | `lenormand_pair` | [English](lenormand-pair/SKILL.md) · [中文](lenormand-pair/SKILL.zh-CN.md) |
| Holy Triangle | `holy_triangle` | [English](holy-triangle/SKILL.md) · [中文](holy-triangle/SKILL.zh-CN.md) |
| Gypsy Cross | `gypsy_cross` | [English](gypsy-cross/SKILL.md) · [中文](gypsy-cross/SKILL.zh-CN.md) |
| Hexagram Spread | `hexagram` | [English](hexagram/SKILL.md) · [中文](hexagram/SKILL.zh-CN.md) |
| Star of Solomon | `solomon_star` | [English](star-of-solomon/SKILL.md) · [中文](star-of-solomon/SKILL.zh-CN.md) |
| Seven Planets Layout | `seven_planets` | [English](seven-planets/SKILL.md) · [中文](seven-planets/SKILL.zh-CN.md) |
| Natal chart | `astrology_natal` | [English](natal-chart/SKILL.md) · [中文](natal-chart/SKILL.zh-CN.md) |
| Transits | `astrology_transit` | [English](transits/SKILL.md) · [中文](transits/SKILL.zh-CN.md) |
| Year ahead | `astrology_yearly` | [English](year-ahead/SKILL.md) · [中文](year-ahead/SKILL.zh-CN.md) |
| Personal reading | `personal_reading` | [English](personal-reading/SKILL.md) · [中文](personal-reading/SKILL.zh-CN.md) |
| Synastry | `astrology_synastry` | [English](synastry/SKILL.md) · [中文](synastry/SKILL.zh-CN.md) |
| Relationship report | `astrology_relationship` | [English](synastry/SKILL.md#relationship-report) · [中文](synastry/SKILL.zh-CN.md) |

## Shared pages

- [card-draws](shared/card-draws.md)
- [charts](shared/charts.md)
- [reports](shared/reports.md)

## Keeping them true

The code is the authority. When positions, decks, orbs, report sections or boundaries change, update the matching pages in both languages. After changing code, run `npm run lint` from the repository root and the tests each page names; GitHub Actions runs every suite on each push. People and questions in the examples are fictional. The reading steps, common mistakes and sample readings are advice to a reader; the site code does not enforce them.
