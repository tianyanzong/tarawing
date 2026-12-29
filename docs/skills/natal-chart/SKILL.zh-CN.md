---
name: natal-chart
description: "在为 Tarawing 解读本命盘（出生星盘），或修改网站对它的计算、展示、分享和报告（类型 astrology_natal）时使用。"
---

# 本命盘

一个人出生时刻的天空，作为可供思考的性格倾向来读。

## 速查

|  |  |
|---|---|
| 解读类型 | `astrology_natal` |
| 页面 | `/astrology?mode=natal` |
| 价格类别 | `astrology` |
| 输入 | 一个人的出生数据（见共用星盘页）。 |

## 解读步骤

1. 先看太阳、月亮，有上升点就一起看，再看日月元素如何相处。
2. 取最紧的三到五个相位，它们比长清单重要。
3. 再看行星落座落宫，个人行星先于外行星。外行星的星座是整代人共有的。
4. 逆行（北交点除外）：这一主题转向内在或被反复审视。
5. 全部扣回提问，以一件可以尝试的事收尾。

## 常见错误

- 在没有数据时解读上升点或宫位。
- 把按中午算的月亮当作确定。
- 把倾向说成固定性格或诊断。
- 解读平南交点或真北交点：它们只供对照，报告只用平北交点。

## 示例

虚构出生数据：1990 年 6 月 15 日 14:30，悉尼

计算结果：

- Sun Gemini, Moon Pisces, Ascendant Scorpio
- Chiron trine Ascendant (orb 0.1°)
- Jupiter trine Ascendant (orb 0.11°)
- Jupiter conjunction Chiron (orb 0.21°, applying)

**解读：**好奇的双子太阳与敏感吸收的双鱼月亮共处：想法和感受可能先各说各话，再达成一致。天蝎上升给人强烈的第一印象。木星拱上升几乎正相位，说明当事人以本来面目出现时成长来得顺畅；木星合凯龙在出生时仍是入相位，提示旧伤处可以逐渐变成能给予他人的东西。本命盘里与轴点的相位没有入、出之分，所以不提。

## 星盘之外（详细报告）

- 二次推运：出生后一天对应一岁；只看推运太阳到火星，1° 以内的接触。
- 太阳与月亮返照：需要确切的出生时间和地点，按出生地起盘。
- 以报告生成当天为基准。

## 报告

- 简版报告：太阳、月亮、上升星座，日月如何配合，最紧的三个相位 CLOSEST ASPECTS，以及本次解读的局限 WHAT LIMITS THIS READING（例如缺少出生时间或地点）。
- 详细报告小节：CHART-POINT GUIDANCE，并附 SECONDARY PROGRESSIONS（二次推运）、SOLAR RETURN（太阳返照）、LUNAR RETURN（月亮返照）

## 开发

- 计算：`server/domain/astrology/chart.js` 的 `computeNatalChart`。界面：`client/features/astrology/NatalMode.tsx`。

## 共用规则

- [出生数据与星盘](../shared/charts.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
