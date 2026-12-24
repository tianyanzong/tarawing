# 占卜方法 skill

Tarawing 的每种解读类型一个 skill，先讲怎么解读，再讲代码在哪里。English: [README.md](README.md)。

| 方法 | 类型 | Skill |
|---|---|---|
| 塔罗单抽 | `tarot` | [English](tarot-draw/SKILL.md) · [中文](tarot-draw/SKILL.zh-CN.md) |
| 扑克牌单抽 | `playing_cards` | [English](playing-cards-draw/SKILL.md) · [中文](playing-cards-draw/SKILL.zh-CN.md) |
| Lenormand 双牌 | `lenormand_pair` | [English](lenormand-pair/SKILL.md) · [中文](lenormand-pair/SKILL.zh-CN.md) |
| 圣三角 | `holy_triangle` | [English](holy-triangle/SKILL.md) · [中文](holy-triangle/SKILL.zh-CN.md) |
| 吉普赛十字 | `gypsy_cross` | [English](gypsy-cross/SKILL.md) · [中文](gypsy-cross/SKILL.zh-CN.md) |
| 六芒星牌阵 | `hexagram` | [English](hexagram/SKILL.md) · [中文](hexagram/SKILL.zh-CN.md) |
| 所罗门之星 | `solomon_star` | [English](star-of-solomon/SKILL.md) · [中文](star-of-solomon/SKILL.zh-CN.md) |
| 七行星牌阵 | `seven_planets` | [English](seven-planets/SKILL.md) · [中文](seven-planets/SKILL.zh-CN.md) |
| 本命盘 | `astrology_natal` | [English](natal-chart/SKILL.md) · [中文](natal-chart/SKILL.zh-CN.md) |
| 行运 | `astrology_transit` | [English](transits/SKILL.md) · [中文](transits/SKILL.zh-CN.md) |
| 未来一年 | `astrology_yearly` | [English](year-ahead/SKILL.md) · [中文](year-ahead/SKILL.zh-CN.md) |
| 真人解读 | `personal_reading` | [English](personal-reading/SKILL.md) · [中文](personal-reading/SKILL.zh-CN.md) |
| 合盘 | `astrology_synastry` | [English](synastry/SKILL.md) · [中文](synastry/SKILL.zh-CN.md) |
| 关系报告 | `astrology_relationship` | [中文](synastry/SKILL.zh-CN.md) · [English](synastry/SKILL.md#relationship-report) |

## 共用页面

- [card-draws](shared/card-draws.zh-CN.md)
- [charts](shared/charts.zh-CN.md)
- [reports](shared/reports.zh-CN.md)

## 维护

代码是依据。牌位、牌组、容许度、报告小节或边界有改动时，同时更新对应的中英文页面。改完代码后，在仓库根目录运行 `npm run lint`，并运行各页面列出的测试；每次推送 GitHub Actions 会运行全部测试。示例中的人物和提问是虚构的。解读步骤、常见错误和示例解读是写给解读者的建议，网站代码本身并不执行它们。
