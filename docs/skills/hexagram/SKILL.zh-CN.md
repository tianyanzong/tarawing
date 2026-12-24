---
name: hexagram
description: "在为 Tarawing 解读七张塔罗牌的六芒星牌阵，或修改网站对它的发牌、展示和报告（类型 hexagram）时使用。"
---

# 六芒星牌阵

用七张牌从各个角度审视一个具体问题。

## 速查

|  |  |
|---|---|
| 解读类型 | `hexagram` |
| 页面 | `/spreads?type=hexagram` |
| 牌组 | 78 张塔罗牌，分正逆位 |
| 张数 | 7 |
| 价格类别 | `spreads` |
| 牌义数据 | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Past | 事情的来路 |
| Present | 当前状态 |
| Future | 接下来临近的发展 |
| Internal Influence | 提问者内在的影响 |
| External Influence | 来自外部的影响 |
| Advice | 建议怎么做 |
| Likely Outcome | 照此发展的可能结果 |

## 解读步骤

1. 先读时间线：Past、Present、Future。
2. 对比 Internal Influence 与 External Influence，指出哪一个更有改变余地。
3. 把 Advice 落成一两个行动，并与两种影响挂钩。
4. 以 Likely Outcome 收尾，若它与 Future 有张力要指出。

## 常见错误

- 罗列七条牌义而不串联。
- 让 Likely Outcome 盖过 Advice。
- 用于模糊的问题；应围绕一个具体问题。

## 示例

提问："Should I take on the team lead role?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| Internal Influence | Strength (reversed) | Self-doubt, insecurity, forcing an outcome. |
| External Influence | The Emperor (upright) | Structure, authority, discipline that builds something lasting. |
| Advice | The Hermit (upright) | Introspection, solitude, seeking inner guidance. |

只列出示例中讨论到的牌。

**解读：**内在方面，逆位 Strength（力量）显示自我怀疑；外在方面，The Emperor（皇帝）带来结构与权威。The Hermit（隐者）建议先静下来思考：答复之前，写下这个职位要求什么、你需要哪些支持。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 牌位与张数：`server/data/spreads.js` 的 `SPREADS.hexagram`；牌组：`server/domain/readingTypes.js` 的 `READING_TYPES.hexagram`（`deck: 'tarot'`）。
- 界面：`client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS` 另写了名称、张数和牌组名，须与服务端保持一致。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
