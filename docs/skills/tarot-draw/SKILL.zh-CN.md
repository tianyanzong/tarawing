---
name: tarot-draw
description: "在为 Tarawing 解读单张塔罗牌，或修改网站对它的抽取、展示和报告（类型 tarot）时使用。"
---

# 塔罗单抽

用一张牌作为看待一个问题的核心视角。

## 速查

|  |  |
|---|---|
| 解读类型 | `tarot` |
| 页面 | `/tarot?deck=tarot` |
| 牌组 | 78 张塔罗牌，分正逆位 |
| 张数 | 1 |
| 价格类别 | `tarot` |
| 牌义数据 | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Draw | 看待问题的核心视角 |

## 解读步骤

1. 说出牌名，以及正位还是逆位。
2. 引用牌义，再说明这个主题在所问之事里是什么样子。
3. 大阿尔卡那（22 张）指向较大的课题，小阿尔卡那（56 张）指向日常事务。花色：权杖 Wands 重行动，圣杯 Cups 重感受，宝剑 Swords 重思考与冲突，星币 Pentacles 重工作与资源。
4. 以一个可以留意或去做的具体事项收尾。一张牌给不出时间表，也给不出定论。

## 常见错误

- 把逆位直接读成相反含义。
- 把“是/否”当作事实回答。
- 再抽一张“补充牌”：网站只抽一张。

## 示例

提问："Will I get the job offer next week?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| Draw | The Star (upright) | Hope, renewal, quiet faith after difficulty. |

**解读：**正位 The Star（星星）讲的是困难之后的希望与更新。它支持你保持开放和稳定，而不是做最坏打算，但它并没有说录用一定会来。本周可做的一步：先想好周五无论结果如何，你要做什么。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 单张抽取：`readingService.js` 的 `computeResult` 从 `tarot` 抽一张，放在牌位 `Draw`。
- 界面：`client/app/(site)/tarot/page.tsx` 的 `DECKS`。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
