---
name: holy-triangle
description: "在为 Tarawing 解读圣三角（过去、现在、未来）塔罗牌阵，或修改网站对它的发牌、展示和报告（类型 holy_triangle）时使用。"
---

# 圣三角

三张牌构成一条从来路到去向的弧线。

## 速查

|  |  |
|---|---|
| 解读类型 | `holy_triangle` |
| 页面 | `/spreads?type=holy_triangle` |
| 牌组 | 78 张塔罗牌，分正逆位 |
| 张数 | 3 |
| 价格类别 | `spreads` |
| 牌义数据 | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Past | 事情的来路 |
| Present | 当前正在起作用的因素 |
| Future | 按现在的模式会走向哪里 |

## 解读步骤

1. 从左到右读成一个故事：原因、压力、走向。
2. 点明从 Past 到 Future 的变化，这条弧线就是回答。
3. Present 是提问者可以行动之处，建议落在这里。
4. 若多张同一花色或多张大阿尔卡那，可点出这一整体主题。

## 常见错误

- 把 Future 说成定局。
- 把三张牌读成互不相干。
- 给建议时忽略 Present 那张牌。

## 示例

提问："Where is this friendship going?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| Past | The Tower (upright) | Sudden upheaval, a foundation giving way to truth. |
| Present | Temperance (upright) | Balance, moderation, patient blending of opposites. |
| Future | The Star (upright) | Hope, renewal, quiet faith after difficulty. |

**解读：**过去有过一次剧变（The Tower 塔），现在要做的是耐心调和（Temperance 节制），方向是重新燃起希望（The Star 星星）。转机取决于保持现在的节奏，建议进行一次平和坦诚的交谈，而不是逼对方表态。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 牌位与张数：`server/data/spreads.js` 的 `SPREADS.holy_triangle`；牌组：`server/domain/readingTypes.js` 的 `READING_TYPES.holy_triangle`（`deck: 'tarot'`）。
- 界面：`client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS` 另写了名称、张数和牌组名，须与服务端保持一致。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
