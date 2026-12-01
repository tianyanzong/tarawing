# 报告与边界

所有 skill 共用。

## 三个阶段

| 阶段 | 由谁生成 | 访问条件 |
|---|---|---|
| 简版报告 | 固定规则，不用 AI | 免费；不登录也能看，登录后保存 |
| 详细报告 | 固定规则，不用 AI | 需登录；可以先打开后付款，状态保持未付款 |
| Deep Insights | AI 服务商或管理员 | 详细报告付款已核验，本项付款也已核验 |

价格按类别在后台设置。分享链接只展示牌面或星盘和简版报告。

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
都不匹配则为一般。主题决定实际建议和行动清单。关键词匹配只认英文。

## 撰写 Deep Insights 报告

网站的报告和提示词是英文。

- 约 700 到 900 个英文单词。
- 先直接回答问题，再写核心模式、主要选择、七天计划和几个反思问题。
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
| 简版与详细报告文字、AI 提示词 | `reportService.js` |
| 按牌位的抽牌措辞 | `cardReport.js`，以及 `server/data/spreadText.js` |
| 调用服务商与回退顺序 | `aiReading.js` |
| Deep Insights 何时生成或排队 | `deepInsightsService.js` |
| 付款状态 | `reportFlowService.js` |
| PDF | `pdfService.js`，字体在 `server/assets/fonts/` |

- 措辞修改后，已经存下的报告不会重写。
- 抽牌报告按牌位名称措辞，不看牌的顺序：每个牌位有自己的说明句，每种牌阵有自己的
  核心模式和结尾句。只有 Holy Triangle 和 Hexagram 描述时间上的推进。遇到代码不认识
  的牌位，或牌阵缺少某个牌位时，使用中性措辞。
- AI 请求最多返回 4000 个 token，每个服务商限时 55 秒。因达到上限而停止的回复算该
  服务商失败，被截断的报告不会保存。
- 付款核验后，报告在后台生成，只在这条记录还没有报告时写入。写入之前订单留在后台
  队列里。
- 后台手动生成会等待结果返回。如果需要尝试第二个服务商，代理可能显示错误，但报告
  其实已经保存。
- PDF 里只要出现内置字体没有的字符，这段文字就改用 Noto Sans SC：只有常规字重，生成
  也更慢。页脚留在报告的最后一页，适用于内置版式和以 `{{footer}}` 结尾的模板。
- 测试：`tests/server/reportService.test.js`、`aiReading.test.js`、
  `paymentVerification.test.js`、`reportFlowService.test.js`、`pdfService.test.js`。
