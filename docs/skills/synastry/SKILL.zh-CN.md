---
name: synastry
description: "在为 Tarawing 解读两人合盘，或修改网站对它的计算、展示、分享和报告（类型 astrology_synastry）时使用。"
---

# 合盘

比较两张出生星盘：连接点，以及彼此行星落入对方哪一宫。不打分。

## 速查

|  |  |
|---|---|
| 解读类型 | `astrology_synastry` |
| 页面 | `/astrology?mode=synastry` |
| 价格类别 | `synastry` |
| 输入 | 两个人：第一人用主字段和可选的 `name`，第二人放在 `partner`（`birthDate` 必填）。姓名最多 40 个字符。录入他人信息须经本人同意，信息会随解读保存。 |

## 解读步骤

1. 先读最紧的跨盘相位，说清哪个点属于谁。
2. 涉及太阳、月亮、金星、火星和轴点的接触分量更大。两颗外行星之间的接触是同龄人共有的。
3. 当对方有宫位时，使用落宫叠加（太阳、月亮、金星、火星）。
4. 描述双方都能察觉并可以讨论的模式，顺畅与摩擦都要讲。
5. 平等对待两个人，不站队。

## 常见错误

- 给契合度打分。
- 预测关系能否长久。
- 评判不在场一方的人品或意图。

## 示例

虚构组合：Ana（1990-06-15 14:30，悉尼）与 Ben（1988-11-02 08:15，墨尔本）

计算结果：

- Ana's Uranus conjunction Ben's Neptune (orb 0.23°)
- Ana's Midheaven trine Ben's Mars (orb 0.28°)
- Ana's Pluto square Ben's Moon (orb 0.65°)
- Ana's Sun trine Ben's Mercury (orb 0.99°)

**解读：**最紧的接触是天王合海王，属于世代性相位，应少给分量。Ben 的行动力支持 Ana 的公众方向（火星拱天顶）。Ana 的冥王刑 Ben 的月亮，可能让 Ben 感到强烈，值得作为话题提出。Ana 的太阳拱 Ben 的水星，说明 Ben 较容易把 Ana 想做的事说清楚。

## 星盘之外（详细报告）

- 中点组合盘：两盘共有星体取中点，双方都有轴点时轴点也取中点，用本命容许度。不计算组合盘宫位。

## 报告

- 简版报告：整体图景 THE BIG PICTURE（最主要的一个相位）、两盘之间最紧的三个相位 CLOSEST CONTACTS（用两人的名字说明），以及本次解读的局限 WHAT LIMITS THIS READING。
- 详细报告小节：SYNASTRY GUIDANCE，并附 COMPOSITE CHART（中点组合盘）

## 关系深度报告

在合盘表单勾选 “Relationship report” 后，解读类型为 `astrology_relationship`（价格类别 `relationship`，默认详细报告 US$19、深度解读 US$39）。

- 合盘结果不变，另加 `timing`：从 `transitDate`（缺省今天）起十二个月内，木星到冥王与双方太阳、月亮、金星、火星、上升的精确接触。月亮和上升需要出生时间。
- 详版报告增加 THE NEXT TWELVE MONTHS；深度解读为 1300 到 1700 个英文词，写给两个人。
- 分享链接不带 `timing`。
- `pairTiming` 在 `server/domain/astrology/yearAhead.js`，文字是 `server/services/yearReport.js` 的 `pairTimingLines`。星盘在工作线程里计算（`server/services/computeService.js` 的 `relationshipChart`）。

## 开发

- 计算：`server/domain/astrology/synastry.js` 的 `computeSynastryChart`；报告用 `composite.js`。界面：`SynastryMode.tsx`、`PairedResult.tsx`。容许度：`orbs.js` 的 `synastry`。

## 共用规则

- [出生数据与星盘](../shared/charts.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
