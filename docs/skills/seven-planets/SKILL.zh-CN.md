---
name: seven-planets
description: "在为 Tarawing 解读七行星塔罗牌阵，或修改网站对它的发牌、展示和报告（类型 seven_planets）时使用。"
---

# 七行星牌阵

为七颗古典行星各代表的生活领域发一张塔罗牌。不需要出生数据，也不计算星体位置。

## 速查

|  |  |
|---|---|
| 解读类型 | `seven_planets` |
| 页面 | `/astrology?mode=seven_planets` |
| 牌组 | 78 张塔罗牌，分正逆位 |
| 张数 | 7 |
| 价格类别 | `astrology` |
| 牌义数据 | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Sun — Core Self | 太阳：核心自我 |
| Moon — Emotions | 月亮：情绪 |
| Mercury — Mind & Communication | 水星：思维与沟通 |
| Venus — Love & Values | 金星：爱与价值 |
| Mars — Drive & Conflict | 火星：行动与冲突 |
| Jupiter — Growth & Luck | 木星：成长与机遇 |
| Saturn — Discipline & Limits | 土星：纪律与限制 |

## 解读步骤

1. 每张牌都放在对应行星的领域里读。
2. 分组：Sun 与 Moon（你是谁、需要什么），Mercury、Venus、Mars（如何相处与行动），Jupiter 与 Saturn（何处发展、何处收敛）。
3. 有提问时，从与问题最贴近的行星读起。
4. 指出最需要关注的领域，并给一个行动步骤。

## 常见错误

- 声称某颗行星在天上或提问者星盘中的位置。
- 掺入出生数据。
- 把七张牌分成好牌坏牌。

## 示例

提问："What should I focus on this year?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| Jupiter — Growth & Luck | Ace of Pentacles (upright) | A solid new opportunity in money, work or health. |
| Saturn — Discipline & Limits | Four of Wands (reversed) | Unease at home or a celebration put off; the joy is quieter or private. |

只列出示例中讨论到的牌。

**解读：**成长牌指向工作、金钱或健康上扎实的新机会，限制牌则显示家里的不安或一场推迟的庆祝。今年把力气放在一个实际的新开端上，并给家里的事定一个明确而从容的时间。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 牌位与张数：`server/data/spreads.js` 的 `SPREADS.seven_planets`；牌组：`server/domain/readingTypes.js` 的 `READING_TYPES.seven_planets`（`deck: 'tarot'`）。
- 界面：`client/app/(site)/astrology/page.tsx` 的 `seven_planets` 标签。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
