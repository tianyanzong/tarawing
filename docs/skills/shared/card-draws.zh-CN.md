# 抽牌类通用规则

所有抽牌类 skill 共用。

## 解读

1. 先看提问。没有提问时，按“此刻我需要看清什么”来读。
2. 先看牌位，再看牌：牌位决定这张牌在说什么。
3. 先引用牌组数据里的牌义，再套到问题上。同一次解读里不要换用别的流派的牌义。
4. 把几张牌连成一个完整的说法。逐张罗列牌义不算解读。
5. 逆位（仅塔罗）：读作这一主题被延迟、转向内在或受阻，而不是意思相反。
6. 抽牌是引发思考的提示。不要因为牌不讨喜就建议重抽，也不要把结果说成注定。

## 开发

### 一次抽牌的流程

1. 页面发送 `POST /api/readings`，带 `type`、可选的 `question` 和可选的 `entropy`
   （64 位十六进制，访客手势的 SHA-256）。
2. [readingService.js](../../../server/services/readingService.js) 调用
   [cardService.js](../../../server/services/cardService.js)。
3. [domain/shuffle](../../../server/domain/shuffle/index.js) 用
   `HMAC-SHA256(服务端 32 字节随机数, entropy)` 生成种子，随机流为
   `HMAC-SHA256(种子, 计数器)`，用拒绝采样做 Fisher-Yates。塔罗正逆位取自同一随机流。
4. 结果存为 `resultBasic.cards`：一组 `{ position, card }`。单张抽取另存 `deck`；牌阵另存
   `spread`、`label` 和 `deck`。

### 必须遵守

- 牌序只来自 `domain/shuffle`，每次解读一个洗牌器。禁止 `Math.random()`。
- 客户端不能提交牌面，也不能选择牌阵使用的牌组。
- `entropy` 只用一次，不保存。没有它也能抽牌。
- 手势只增加参与感，不要描述成让抽牌“更随机”。
- 抽牌不需要账号。

### 前端

- 仪式与手势摘要：`client/features/draw/`（`ShuffleRitual`、`useDrawEntropy`、
  `entropy/collector.ts`）。不支持 Web Crypto 的环境不显示仪式。
- 牌面：`features/draw/components/CardDisplay.tsx`。卡图按牌组经
  `features/draw/art/load.ts` 下载；`art/deckCache.ts` 记录每种类型用哪个牌组。
- 请求与标签页记忆：`features/readings/useReadingRequest.ts`、`client/state/`。

### 新增牌阵

1. `server/data/spreads.js`（名称、张数、牌位）。
2. `server/services/cardService.js` 的 `SPREAD_DECK`。
3. `server/data/categories.js`（价格类别）。
4. `server/schemas/index.js` 的 `READING_TYPES`。
5. `server/services/reportService.js` 的 `CARD_TYPES`。
6. 报告措辞：每个新牌位名称在 `server/data/spreadText.js` 里加一句说明，并在
   `server/services/cardReport.js` 里写这个牌阵的核心模式和结尾句。
7. `client/features/draw/art/deckCache.ts`，以及
   `client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS`。
8. 测试，以及 `docs/skills/` 里中英文两份 skill。

### 测试

`tests/server/spreads.test.js`、`shuffle.test.js`、`createReadingSchema.test.js`、
`reportService.test.js`；`tests/client/entropy.test.ts`、`cardArt.test.ts`、
`deckArt.test.ts`；浏览器测试 `tests/client/e2e/draw.spec.ts`。
