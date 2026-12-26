---
name: year-ahead
description: "在为 Tarawing 解读未来十二个月，或修改网站对它的计算、展示、分享、定价和报告（类型 astrology_yearly）时使用。"
---

# 未来一年

一年里慢行星在哪些月份与本命盘形成接触。

## 速查

|  |  |
|---|---|
| 解读类型 | `astrology_yearly` |
| 页面 | `/astrology?mode=yearly` |
| 价格类别 | `forecast`（默认详细报告 US$19、深度解读 US$39） |
| 输入 | 一个人的出生数据，`transitDate` 作为这一年的第一天（缺省今天）。 |

## 计算内容

- 火星、木星、土星、天王、海王、冥王对本命太阳、月亮、水星、金星、火星、木星、土星、上升和天顶。
- 每个主要相位精确的那一天，逆行重复的也列出。火星只列合、刑、冲。
- 木星和土星越过宫头、换到另一个本命宫位的那一天，顺行和逆行都算（需要出生时间和地点）。
- 没有出生时间时不算月亮：用中午位置会把日期算错。

## 解读步骤

1. 先说最慢的行星和反复经过形成的两三个主题。
2. 再逐月说明。没有接触的月份是巩固期。
3. 日期表示主题最强的时候，绝不表示那天会发生什么事。

## 报告

- 简版：THE YEAR AT A GLANCE 和带日期的 MAIN THEMES。
- 详版：YOUR TWELVE MONTHS，之后是从第一天起算的次限推运、太阳返照和月亮返照。
- 深度解读：1300 到 1700 个英文词（中日文约 2400 到 3200 字），逐月撰写。

## 开发

- 计算：`server/domain/astrology/yearAhead.js` 的 `computeYearChart`。文字：`server/services/yearReport.js`。界面：`YearMode.tsx`、`YearResult.tsx`。
- 在工作线程里计算（`server/services/computeService.js` 的 `yearChart`）；同一地址或账号十分钟内最多请求十次年运或关系报告。
- 测试：`tests/server/yearAhead.test.js`、`yearReading.integration.test.js`；浏览器测试 `tests/client/e2e/year.spec.ts`。

## 通用规则

- [出生数据与星盘](../shared/charts.md)
- [报告与边界](../shared/reports.md)
