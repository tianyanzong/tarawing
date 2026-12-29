---
name: transits
description: "在为 Tarawing 解读本命盘行运，或修改网站对它的计算、展示、分享和报告（类型 astrology_transit）时使用。"
---

# 行运

把选定日期的天空叠在本命盘上，看当下哪些接触最紧。

## 速查

|  |  |
|---|---|
| 解读类型 | `astrology_transit` |
| 页面 | `/astrology?mode=transit` |
| 价格类别 | `transit` |
| 输入 | 一个人的出生数据，加 `transitDate`（页面默认填今天；服务端缺省为 UTC 当天）和 `transitTime`（缺省中午），按出生时区或偏移解读，夏令时按该日期计算。 |

## 解读步骤

1. 先说明日期，所说的一切都属于这一天。
2. 从最紧的相位读起，表述为“行运某星对本命某点”。
3. 权衡时长：土星、天王、海王、冥王描述数周到数月；太阳、水星、金星、火星是几天；月亮只有几小时，取决于所用时刻。
4. 有宫位时，说明慢行星正经过本命哪一宫。
5. 给出应对这一主题的方式，绝不说会发生什么。

## 常见错误

- 把月亮行运看得和外行星行运一样重。
- 预言当天会发生某事。
- 没有确切出生时间地点却解读行运落宫。

## 示例

同一虚构出生数据，2026 年 12 月 1 日中午的行运

计算结果：

- Transiting Saturn square natal Uranus (orb 0.16°, separating)
- Transiting Moon square natal Mercury (orb 0.99°, separating)
- Transiting Pluto trine natal Mercury (orb 1.6°, applying)

**解读：**这一天最紧也最持久的主题是土星刑天王：结构与对自由空间的需要相互挤压，适合调整某项承诺而不是直接打破；它虽是出相位，但土星正在逆行、即将转为顺行，12 月下旬会再次精确，所以不要说这个主题已经过去。冥王拱水星是入相位，还在增强，支持把有分量的话说出来。月亮刑水星只持续几小时，可以一笔带过或不提。

## 星盘之外（详细报告）

- 推运与返照的算法同本命盘，但以行运日期为基准。
- 没有紧密相位时如实说明：网站把它读作按自己的优先级行动的时段。

## 报告

- 简版报告：整体图景 THE BIG PICTURE（最主要的一个相位）、最紧的三个行运相位 CLOSEST CONTACTS，以及本次解读的局限 WHAT LIMITS THIS READING。
- 详细报告小节：TRANSIT GUIDANCE，并以行运日期为基准附 SECONDARY PROGRESSIONS、SOLAR RETURN、LUNAR RETURN

## 开发

- 计算：`server/domain/astrology/transit.js` 的 `computeTransitChart`。界面：`TransitMode.tsx`、`PairedResult.tsx`。容许度：`orbs.js` 的 `transit`。

## 共用规则

- [出生数据与星盘](../shared/charts.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
