---
name: gypsy-cross
description: "在为 Tarawing 解读五张扑克牌的吉普赛十字牌阵，或修改网站对它的发牌、展示和报告（类型 gypsy_cross）时使用。"
---

# 吉普赛十字

从去掉 2 到 5 的 36 张扑克牌中发五张：助力、阻力、根基与结果。适合看关系里的卡点。

## 速查

|  |  |
|---|---|
| 解读类型 | `gypsy_cross` |
| 页面 | `/spreads?type=gypsy_cross` |
| 牌组 | 36 张扑克牌（去掉 2 到 5），无逆位 |
| 张数 | 5 |
| 价格类别 | `spreads` |
| 牌义数据 | [playingCardsDeck.js](../../../server/data/playingCardsDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| The Querent | 提问者当下的状态 |
| What Helps | 可以借助的力量 |
| What Hinders | 阻碍，可能是隐藏的 |
| The Foundation | 局面所依托的基础 |
| The Outcome | 照现状会走向哪里 |

## 解读步骤

1. 先看 The Querent，再看其下的 The Foundation。
2. 对照 What Helps 与 What Hinders，这一对是牌阵的核心。
3. 把 The Outcome 读作“若这一平衡不变会如何”，并指出什么能改变它。
4. 数花色：某一花色多，说明该领域占主导。没有逆位。

## 常见错误

- 用完整的 52 张或包含 2 到 5。
- 把 What Hinders 归咎于另一个人。
- 脱离助力和阻力单独解读 The Outcome。

## 示例

提问："Why do we keep arguing?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| The Querent | 7 of Hearts | Points to a test of patience within love and relationships. |
| What Helps | K of Clubs | Points to an authoritative, mature influence steering work, ambition, and communication. |
| What Hinders | 10 of Spades | Points to completion or a full cycle in challenge, effort, and hard truth. |

只列出示例中讨论到的牌。

**解读：**感情里的耐心正在受考验（红心 7）。在沟通上一个沉稳、有经验的声音能帮忙（梅花 K），而一段漫长的付出或难以面对的实情正在拖累你们（黑桃 10）。

## 报告

- 简版报告：逐张列出牌位和牌义，末尾一句总结。
- 详细报告小节：CARD-BY-CARD GUIDANCE

## 开发

- 牌位与张数：`server/data/spreads.js` 的 `SPREADS.gypsy_cross`；牌组：`cardService.js` 的 `SPREAD_DECK.gypsy_cross = 'playing_cards_36'`。
- 界面：`client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS` 另写了名称、张数和牌组名，须与服务端保持一致。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
