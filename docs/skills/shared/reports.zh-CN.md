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
| 调用服务商与回退顺序 | `aiReading.js` |
| Deep Insights 何时生成或排队 | `deepInsightsService.js` |
| 付款状态 | `reportFlowService.js` |
| PDF | `pdfService.js` |

- 措辞修改后，已经存下的报告不会重写。
- 详细抽牌报告按牌的顺序（首张、中间、末张）描述每张牌的作用，而不是按牌位名称，
  因此 “What Helps” 或 Sun 牌位可能配上不贴切的说明。解读时以各 skill 里的牌位为准。
- AI 请求最多返回 1200 个 token。接近 900 词的报告可能被截断，尚未实测。
- 测试：`tests/server/reportService.test.js`、`aiReading.test.js`、
  `reportFlowService.test.js`、`pdfService.test.js`。
