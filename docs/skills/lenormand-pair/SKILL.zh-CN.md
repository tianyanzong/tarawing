---
name: lenormand-pair
description: "在为 Tarawing 解读 Lenormand 双牌，或修改网站对它的发牌、展示和报告（类型 lenormand_pair）时使用。"
---

# Lenormand 双牌

两张牌连成一个短语：主题，以及改变它的因素。

## 速查

|  |  |
|---|---|
| 解读类型 | `lenormand_pair` |
| 页面 | `/spreads?type=lenormand_pair` |
| 牌组 | 36 张 Lenormand 牌，无逆位 |
| 张数 | 2 |
| 价格类别 | `spreads` |
| 牌义数据 | [lenormandDeck.js](../../../server/data/lenormandDeck.js) |

## 牌位

| 牌位 | 读作 |
|---|---|
| Subject | 事情本身（主题） |
| Modifier | 主题被如何修饰或改变 |

## 解读步骤

1. 把第一张读作名词，第二张读作描述它的词。
2. 先用两张牌造出一句话，再分别解释。
3. 保持具体：消息、地点、人、钱、延误。避免长篇心理分析。
4. Man 与 Woman 可以代表提问者或另一个人；说明你的假设，或保留两种可能。

## 常见错误

- 把两张牌的顺序调换。
- 使用逆位：这副牌没有逆位。
- 把第二张当作结果；它是修饰语。

## 示例

提问："What is happening with my application?"

| 牌位 | 牌 | 读作 |
|---|---|---|
| Subject | Ship | Travel, distance, movement away from home. |
| Modifier | Letter | A document, message, or piece of written news. |

**解读：**Ship（船）是移动或距离，Letter（信）把它变成文书：事情正通过文件推进，可能跨越距离。核对哪些已寄出、在等什么、要送到哪里。

## 报告

- 简版报告：先写整体图景 THE BIG PICTURE（指出先看哪几张牌，雷诺曼对牌还写出两张合成的短语，有大牌、重复花色或逆位时一并说明），再逐张列出牌位和牌义 CARD BY CARD，末尾一句总结。
- 详细报告小节：HOW THE CARDS CONNECT（牌与牌之间的关系，不重复逐张牌义）；NEXT 7 DAYS 的第一个行动来自本次抽到的牌。

## 开发

- 牌位与张数：`server/data/spreads.js` 的 `SPREADS.lenormand_pair`；牌组：`server/domain/readingTypes.js` 的 `READING_TYPES.lenormand_pair`（`deck: 'lenormand'`）。
- 界面：`client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS` 另写了名称、张数和牌组名，须与服务端保持一致。
- 修改牌位、牌组或牌义时先改代码，再同步本页的中英文两版。

## 共用规则

- [抽牌类规则](../shared/card-draws.zh-CN.md)
- [报告与边界](../shared/reports.zh-CN.md)
