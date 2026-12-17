---
name: playing-cards-draw
description: "在为 Tarawing 解读单张扑克牌占卜，或修改网站对它的抽取、展示和报告（类型 playing_cards）时使用。"
---

# 扑克牌单抽

从 52 张扑克牌里抽一张，快速、务实。

## 速查

|  |  |
|---|---|
| 解读类型 | `playing_cards` |
| 页面 | `/tarot?deck=playing_cards` |
| 牌组 | 52 张扑克牌，无逆位 |
| 张数 | 1 |
| 价格类别 | `tarot` |
| 牌义数据 | [playingCardsDeck.js](../../../server/data/playingCardsDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Draw | 看待问题的核心视角 |

## 解读步骤

1. 花色给出领域：红心 Hearts 感情与关系，方块 Diamonds 金钱与物质，梅花 Clubs 工作、抱负与沟通，黑桃 Spades 挑战、付出与难听的实话。
2. 点数给出走向，从新开端（A）到完成（10）；J、Q、K 表示某种影响力或行事方式。
3. 用一两句平实的话把两者结合到问题上，再给一个实际步骤。
4. 本方法没有逆位。

## 常见错误

- 套用塔罗牌义或逆位。
- 把黑桃当坏消息：它表示付出与坦白。
- 把 J、Q、K 认定为某个具体的人。

## 示例

提问："How will the new budget go?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| Draw | 9 of Diamonds | A welcome surprise or gain in money matters. |

**解读：**方块说明这确实是金钱事务，这张九带来意外的好消息或进账。预算可能比担心的顺利，指望它之前先核对数字。这是供思考的提示，不是财务建议。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 单张抽取：`readingService.js` 的 `computeResult` 从 `playing_cards` 抽一张，放在牌位 `Draw`。
- 界面：`client/app/(site)/tarot/page.tsx` 的 `DECKS`。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
