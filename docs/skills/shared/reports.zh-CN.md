# 报告与边界

所有 skill 共用。

## 三个阶段

| 阶段 | 由谁生成 | 访问条件 |
|---|---|---|
| 简版报告 | 固定规则，不用 AI | 免费，自动显示；不登录也能看，登录后保存 |
| 详细报告 | 固定规则，不用 AI | 访客只看第一部分；账号注册后前 7 天免费（可设置；网站能发邮件时须先确认邮箱），之后每份单独付款；免费期间旁边可能提示捐款 |
| Deep Insights | AI 服务商或管理员撰写，由管理员发布 | 一次付款：二维码订单由管理员核验，或刷卡由 Stripe 确认 |

价格按类别在后台设置。真人解读（`personal_reading`）例外：没有详细报告，也没有 AI 草稿，
由人撰写回答，且不能分享。分享链接只展示牌面或星盘和简版报告，预览图只有类型和牌面。涉及自伤或伤人的提问只返回
求助方式：不抽牌、不保存。

## 详细报告结构

小标题在网站上是英文：

1. DIRECT RESPONSE（直接回应）
2. CENTRAL PATTERN（核心模式）
3. 各方法自己的小节（各 skill 里写明）
4. PRACTICAL GUIDANCE（实际建议）
5. NEXT 7 DAYS（未来 7 天的三个行动）
6. QUESTIONS TO REFLECT ON（反思问题）
7. IMPORTANT BOUNDARY（重要边界）

系统按提问里的关键词判断主题，依次匹配：身心状态、关系、事业、金钱、转变、抉择，
都不匹配则为一般。主题决定实际建议和行动清单。关键词匹配只认英文。抽牌类的第一个行动来自抽到的牌。
提问属于关系、事业或金钱时，每张牌用对应主题的句子（`server/data/*Topics.js`）；
其他提问用牌的通用牌义。

## 撰写 Deep Insights 报告

网站的报告和提示词是英文。

- 约 700 到 900 个英文单词。
- 固定四部分：一句话定调（直接回答问题）、三到五个维度、三到五条具体行动（做什么、对谁、何时）、一个需要留意的盲点。
- 围绕最突出的几处矛盾展开，不逐张牌、逐颗行星罗列。牌要结合牌位并与另一张牌对照，行星要结合宫位和相位。
- 克制、具体：不宿命、不制造焦虑、不写空泛鼓励。
- 在详细报告的基础上深入，不要逐行复述。
- 紧扣提问和这次的牌或星盘要点。语气温和、踏实。
- 区分洞见与确定性。
- 只输出报告本身。
- PDF 能打印拉丁字母、中文、日文、希腊字母和西里尔字母。不要用表情符号和其他文字
  （如韩文、阿拉伯文），它们打印出来是空白。

## 边界

- 不给医疗、法律、财务建议，不诊断任何健康状况。
- 不承诺任何事情一定发生。
- 涉及健康、法律或重大金钱风险时，建议咨询专业人士。
- 详细报告以这段声明结尾："This is reflective guidance, not a prediction,
  diagnosis, legal opinion, or financial instruction. You remain responsible for choices
  that affect your health, money, relationships, and legal obligations."

## 开发

| 部分 | `server/services/` 下的文件 |
|---|---|
| 简版与详细报告文字 | `reportService.js`、`natalReport.js`（本命盘）、`reportGuidance.js`（主题、建议和分节顺序） |
| 按牌位的抽牌措辞 | `cardReport.js`，以及 `server/data/spreadText.js` |
| 牌间联系和按牌给出的行动 | `cardConnections.js`、`server/data/cardTones.js`、`lenormandPhrases.js` |
| 核心矛盾点（`core_focus`） | `featureExtractor.js` |
| AI 提示词 | `deepInsightsPrompt.js` |
| AI 报告的固定部分：schema、检查与排版 | `deepInsightsFormat.js` |
| 服务商之间的回退顺序 | `aiReading.js` |
| 调用服务商、token 与时间上限 | `aiProviders.js` |
| 自动草稿的每日上限与 AI 调用记录 | `aiUsageService.js` |
| 起草、排队与发布 | `deepInsightsService.js` |
| 付款状态与订单号 | `reportFlowService.js` |
| 排队的草稿与邮件 | `jobQueue.js`、`jobRunner.js`、`jobHandlers.js` |
| 付款与草稿邮件 | `paymentNoticeService.js` |
| 危机提问 | `server/domain/safety/crisis.js` |
| PDF | `pdfService.js`，字体在 `server/assets/fonts/`；经 `computeService.js` 在工作线程里生成 |

- 措辞修改后，已经存下的报告不会重写。
- 抽牌报告按牌位名称措辞，不看牌的顺序：每个牌位有自己的说明句，每种牌阵有自己的
  核心模式和结尾句。只有 Holy Triangle 和 Hexagram 描述时间上的推进。遇到代码不认识
  的牌位，或牌阵缺少某个牌位时，使用中性措辞。
- 提示词在生成时现场拼装：系统提示放规则（按提问语言、解读方法、语气、安全边界），本次解读放在
  一个 JSON 数据块里，`core_focus` 在最前。提示词要求中文约 1300 到 1700 字。
- AI 请求最多返回 5000 个 token（OpenAI 格式为 16000），每个服务商限时 55 秒。拒答、被过滤、被截断或过短的
  回复不保存，Markdown 记号会去掉，失败记录在后台 Monitor。
- 订单付款后，草稿任务在同一个事务里排队。失败会重试，因重启中断的会接着做；管理员已写的
  草稿不会被覆盖。
- 自动草稿有每日上限：每个账号 20 次，全站 200 次。超出上限，或 AI 回复 `[[NEEDS_REVIEW]]` 时，
  报告留给人来写，并通知管理员。管理员主动要的草稿不计数。后台 AI usage 页按天和按模型显示调用
  次数与 token 数。
- AI 结果只是草稿，管理员发布后客户才能看到；只有首次发布发通知。
- PDF 里只要出现内置字体没有的字符，这段文字就改用 Noto Sans SC：只有常规字重，生成
  也更慢。页脚留在报告的最后一页，适用于内置版式和以 `{{footer}}` 结尾的模板。
- 测试：`tests/server/reportService.test.js`、`reportWording.test.js`、
  `safetyAndPrompt.test.js`、`aiReading.test.js`、`paymentVerification.test.js`、
  `reportFlowService.test.js`、`reportDoc.test.js`、`followUp.test.js`、
  `jobs.integration.test.js`、`jobRunner.test.js`、`aiLimits.integration.test.js`、
  `detail.integration.test.js`、`pdfService.test.js`。

报告按章节存储（`server/domain/reportDoc.js`）：写报告的代码用 `== 标题 ==` 标出标题行，`1.` 或 `-` 开头的行成为列表，详细报告开头是 IN SHORT。

## 会员价格与咨询

Deep Insights（按类别）、详细报告（所有类别共用一行折扣）和人工咨询有会员折扣；简单报告对所有人免费。详细报告在账号注册后的免费天数内（`detailFreeDays`）免费，价格为 0 的等级也免费；访客只能从 `getDetailPreview` 拿到它的第一部分。免费试用期间，个人解读和人工咨询仍按标价。
客户付的价格是标价减去其等级在后台设置的折扣（`server/services/pricingService.js`），订单上同时保存标价。优惠码和优惠券按标价计算，不与会员折扣叠加，取较低的价格（`server/domain/promo.js`、`server/services/promoOrderService.js`）。价格为 0 时不走付款（用码后变成免费的订单，要先由客户点按钮确认）：订单记为已付 0 元，报告照常进入待写队列。
咨询是付费产品：问题先以 `awaiting_payment` 保存并生成订单，付款核对通过后才会出现在管理员面前。

## 追问

Deep Insights 报告发布后可追问一次（最多 500 字，含在价格里）。只回答所问的内容，依据同一组牌或星盘和报告本身。规则与报告相同，管理员发布后客户才能看到（`server/services/followUpService.js`）。承诺在提问后三天内回答。
