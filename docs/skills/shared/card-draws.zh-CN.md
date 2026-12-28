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

1. 页面发送 `POST /api/readings`，带 `type`、可选的 `question`、可选的 `entropy`
   （64 位十六进制，访客手势的 SHA-256）和 `requestId`。涉及危机的提问到此为止：不抽牌、
   不保存。
2. [readingService.js](../../../server/services/readingService.js) 调用
   [cardService.js](../../../server/services/cardService.js)。
3. [domain/shuffle](../../../server/domain/shuffle/index.js) 用
   `HMAC-SHA256(服务端 32 字节随机数, entropy)` 生成种子，随机流为
   `HMAC-SHA256(种子, 计数器)`，用拒绝采样做 Fisher-Yates。塔罗正逆位取自同一随机流。
4. 结果存为 `resultBasic.cards`：一组 `{ position, positionIndex, positionMeaning, cardId,
   isReversed, card }`；旧解读只有 `position` 和 `card`。单张抽取另存 `deck`；牌阵另存
   `spread`、`label` 和 `deck`。
5. 种子单独存在 `readings.draw_proof`，发牌之后以 `drawProof` 返回。

### 必须遵守

- 牌序只来自 `domain/shuffle`，每次解读一个洗牌器。禁止 `Math.random()`。
- 客户端不能提交牌面，也不能选择牌阵使用的牌组。
- `entropy` 只用一次，不保存。没有它也能抽牌。
- 种子只给能打开这次解读的人，不能放进 `resultBasic`、分享链接或后台接口。复现抽牌只能说明
  牌面与种子一致，不能说明种子是怎么选的，不要夸大。
- 手势只增加参与感，不要描述成让抽牌“更随机”。
- 抽牌不需要账号。同一地址或账号十分钟内最多请求 30 次解读。
- 用同一个 `requestId` 再次发送，得到的是已保存的那次解读，不会重新抽牌，而且只给当初抽牌
  的人。修改页面的请求方式时要保留这一点。
- 没有收到回复的抽牌，编号会留在标签页里（`client/state/reducer.ts` 的 `draws`），刷新后再问同一个
  问题，得到的还是同一组牌。退出登录或关闭标签页后就不再保留。
- 分享链接和它的预览图只展示牌面，不含提问。

### 前端

- 仪式与手势摘要：`client/features/draw/`（`ShuffleRitual`、`useDrawEntropy`、
  `entropy/collector.ts`）。不支持 Web Crypto 的环境不显示仪式。
- 牌面：`features/draw/components/CardDisplay.tsx`。卡图按牌组经
  `features/draw/art/load.ts` 下载；`client/lib/readingTypes.ts` 记录每种类型用哪个牌组。
- 复现抽牌：`features/draw/proof/replay.ts` 和 `components/DrawProofPanel.tsx`。
- 抽牌：`features/draw/useCardDraw.ts` 和 `components/CardDrawPanel.tsx`，所有发牌的页面共用。
- 请求与标签页记忆：`features/readings/useReadingRequest.ts`、同目录的 `drawNumber.ts`、`client/state/`。
- 分享链接的预览图：`features/share/SharePreview.tsx`，牌图取自 `server/assets/cards/`。

### 新增牌阵

1. `server/data/spreads.js`（名称、张数、牌位）。
2. `server/domain/readingTypes.js`（名称、价格类别、牌组），以及前端的同一份
   `client/lib/readingTypes.ts`；`tests/client/readingTypes.test.ts` 会比较两者。
3. 报告措辞：每个新牌位名称在 `server/data/spreadText.js` 里加一句说明，并在
   `server/services/cardReport.js` 里写这个牌阵的核心模式和结尾句。
4. `client/app/(site)/spreads/page.tsx` 的 `SPREAD_OPTIONS`。
5. 测试，以及 `docs/skills/` 里中英文两份 skill。

### 测试

`tests/server/spreads.test.js`、`shuffle.test.js`、`createReadingSchema.test.js`、
`reportService.test.js`、`cardMeanings.test.js`、`reliability.integration.test.js`（重复
抽牌）；`tests/client/entropy.test.ts`、`cardArt.test.ts`、
`deckArt.test.ts`、`drawNumber.test.ts`；浏览器测试 `tests/client/e2e/draw.spec.ts`、
`reliability.spec.ts`、`sharePreview.spec.ts`。
