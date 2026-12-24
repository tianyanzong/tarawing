---
name: star-of-solomon
description: "在为 Tarawing 解读八张塔罗牌的所罗门之星牌阵，或修改网站对它的发牌、展示和报告（类型 solomon_star）时使用。"
---

# 所罗门之星

用八张牌处理深层、复杂的处境；需要一个认真的问题。

## 速查

|  |  |
|---|---|
| 解读类型 | `solomon_star` |
| 页面 | `/spreads?type=solomon_star` |
| 牌组 | 78 张塔罗牌，分正逆位 |
| 张数 | 8 |
| 价格类别 | `spreads` |
| 牌义数据 | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Root Cause | 问题的根源 |
| Present State | 现状 |
| Hidden Influence | 尚未看见的影响 |
| What Blocks You | 阻碍 |
| What Supports You | 支持 |
| Near Future | 近期动向 |
| Deeper Lesson | 要学会的功课 |
| Ultimate Outcome | 长远结果 |

## 解读步骤

1. 成对阅读：Root Cause 与 Present State；What Blocks You 与 What Supports You；Near Future 与 Ultimate Outcome。
2. 用 Hidden Influence 解释第一组，以“可能”的口吻表达。
3. 让 Deeper Lesson 成为串联各组的主线。
4. 以近期可做的行动收尾；Ultimate Outcome 保持开放。

## 常见错误

- 把 Hidden Influence 说成关于他人的事实。
- 把 Ultimate Outcome 当作宿命。
- 写成八段互不相连的小解读。

## 示例

提问："Why do I keep stalling on my own work?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| What Blocks You | The Devil (upright) | Attachment, temptation, a pattern that has become a trap. |
| What Supports You | The Magician (upright) | Willpower, resourcefulness, turning ideas into action. |
| Deeper Lesson | The Hanged Man (upright) | Surrender, a new perspective gained by pausing. |

只列出示例中讨论到的牌。

**解读：**阻碍是已经成为陷阱的习惯（The Devil 恶魔），支持是你自身的应变与行动力（The Magician 魔术师）。功课（The Hanged Man 倒吊人）是：主动停一停、换个角度，比硬撑更有用。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 牌位与张数：`server/data/spreads.js` 的 `SPREADS.solomon_star`；牌组：`server/domain/readingTypes.js` 的 `READING_TYPES.solomon_star`（`deck: 'tarot'`）。
- 界面：`client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS` 另写了名称、张数和牌组名，须与服务端保持一致。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
