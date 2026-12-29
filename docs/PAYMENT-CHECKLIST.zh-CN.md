# 收款前清单

适用于生产 tarawing.com。按顺序做，后面的步骤依赖前面的。核对日期：2026-12-29，版本 `b0daf4f`（对照代码、线上价格和 DNS，没有登录后台查看）。

标记：**【你】** 只能由你做（账号、密码、密钥、付款）；**【可代办】** 可以交给开发做，动手前会先问你。

后台首页（Admin > Overview）有 “Set-up checklist”，会显示收款方式、Stripe、邮件、AI、咨询是否设好。它只看有没有填，不代表真的能用。

## 必须先解决的三件事

| 问题 | 不处理的后果 | 在哪一步处理 |
|---|---|---|
| 域名有两条互相冲突的 SPF 记录，DMARC 设为严格拒收 | 用 @tarawing.com 发的邮件大多会被拒收 | 第 2 步 |
| “Public site URL” 的默认值是 `http://localhost:3300` | 客户刷卡后会被送到打不开的网址，邮件里的链接也打不开 | 第 3 步 |
| Stripe 对占卜类业务有限制 | 账号可能被拒或之后被关，款项被冻结 | 第 5 步 |

## 第 1 步：服务器密钥和管理员账号

后台保存的 Stripe、邮件和 AI 密钥用服务器密钥加密。以后再换服务器密钥，这些都要重填，所以先换。

- [ ] 【可代办】生产 `.env` 的 `JWT_SECRET` 换成新的随机值，并设好 `SETTINGS_ENCRYPTION_KEY`。换之前和之后各备份一次 `.env`。换完所有人要重新登录。如果 `SETTINGS_ENCRYPTION_KEY` 现在是空的，先把它设成**旧的** `JWT_SECRET`，否则已保存的密钥会读不出来（见 README 的 “Replacing a weak JWT_SECRET”）。
- [ ] 【你】管理员改用强密码，删掉不用的管理员账号（Admin accounts）。
- [ ] 【你】给超级管理员设好两步登录，确认能用后再要求所有管理员使用。
- [ ] 【你】如果有演示账号 `demo@tarawing.app`，在 Admin > Users 停用。

## 第 2 步：域名邮箱（Cloudflare 的 DNS 页面）

现在的记录相当于声明“这个域名不发邮件”（2026-12-29 查询，仍未改）：

| 名称 | 类型 | 内容 | 怎么处理 |
|---|---|---|---|
| `tarawing.com` | TXT | `v=spf1 -all` | **删除** |
| `tarawing.com` | TXT | `v=spf1 include:spf.efwd.spaceship.net ~all` | 保留。一个域名只能有一条 SPF |
| `*._domainkey` | TXT | `v=DKIM1; p=`（所有签名作废） | 保留。下面新加的具体记录会优先 |
| `_dmarc` | TXT | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;` | 保留 |
| `tarawing.com` | MX | `mx1`、`mx2.efwd.spaceship.net` | **不要动**，`support@` 靠它收信 |

以下以 [Resend](https://resend.com/docs/knowledge-base/cloudflare.md) 为例，免费额度每天 100 封、每月 3000 封（2026-12-27 查看）。换别家也可以，但必须能用 `tarawing.com` 本身做 DKIM 签名。

- [ ] 【你】在 Resend 添加域名 `tarawing.com`。不要用子域名，否则签名域名和发件地址不一致，会被现在的 DMARC 拒收。
- [ ] 【你】在 Cloudflare 删除 `v=spf1 -all` 那一条。
- [ ] 【你】按 Resend 页面给出的内容新增三条记录：`resend._domainkey`（TXT）、`send`（MX，优先级 10）、`send`（TXT）。
- [ ] 【你】等 Resend 显示域名已验证，再建一个只能发信的 API key。
- [ ] 【可代办】从外部查一遍记录是否正确。
- [ ] 【你】从别的邮箱给 `support@tarawing.com` 发一封信，确认收得到。这个地址公开在 FAQ 页上。

## 第 3 步：网站发邮件

位置：Admin > Settings > Features，只有超级管理员能改，保存时要输入密码。

- [ ] 【你】填 SMTP。用 Resend 时：host `smtp.resend.com`，port `465`，勾选 “Use implicit TLS”，username `resend`，password 填 API key。
- [ ] 【你】From email 填 `no-reply@tarawing.com`，Reply-to 填 `support@tarawing.com`。
- [ ] 【你】**Public site URL 填 `https://tarawing.com`**。
- [ ] 【你】勾选 “Enable SMTP email”，给自己发一封测试邮件。Gmail 和 Outlook 各试一次，看有没有进垃圾箱。
- [ ] 【你】在 General 标签填接收付款通知的地址（“Notify this address of payments and drafts”）。

设好以后，新账号要先确认邮箱，才能用 7 天免费详细报告和免费试用。

## 第 4 步：AI 草稿

付款后，深度解析先由 AI 写草稿，管理员看过并发布，客户才能看到。没有设 AI 时，要由管理员手写。

- [ ] 【你】在 Admin > Settings > AI mechanism 添加服务商和密钥，并在服务商那边设每月消费上限。
- [ ] 【你】用自己的一份解读生成草稿，看质量是否值 29 美元。**至今还没有用真实 AI 试过。**
- [ ] 【你】决定谁负责审稿和撰写。网站承诺深度解析和个人解读在**确认付款后三天内**完成，追问在**提出后三天内**回答（条款都写明，付款窗口写明前者）。网站最多给通知邮箱发两次提醒：剩最后一天时一次，过期后再一次（要先设好 SMTP 和通知邮箱）；概览的 “Reports due” 和 Admin > Deep Insights 的 “Due” 列也会显示。过期后客户也会收到一次站内延迟通知。

网站自带每日上限：自动草稿每个账号 20 次、全站 200 次。

## 第 5 步：选收款方式

可以只开一种，也可以两种都开。

### 方式 A：二维码收款（人工核对）

- [ ] 【你】在 Admin > Settings > Payment methods 添加方式，上传收款码（PNG、JPEG 或 WebP，不超过 1 MiB），勾选 Enabled。
- [ ] 【你】确认收款账户允许商业收款。
- [ ] 【你】注意币种：网站显示的是美元。如果收款码收的是人民币等其他货币，要先决定怎么告诉客户实付金额；网站不会换算。
- [ ] 【你】安排每天核对。客户提交后，要在 Admin > Orders 点 “Verify payment” 才算付款。

二维码买的会员不会自动续费。

### 方式 B：刷卡（Stripe）

**先问 Stripe 是否接受这个业务，再做设置。** Stripe 的[限制业务名单](https://stripe.com/legal/restricted-businesses)把 “Psychic services and fortune tellers”（通灵和算命服务）列在日本、墨西哥和泰国的禁止名单里。2026-12-27 查看时，澳大利亚、美国等地没有这一条，但名单注明并不完整，最终由 Stripe 审核决定。

- [ ] 【你】联系 Stripe 支持，如实说明业务（在线塔罗和占星报告，按份付费和会员订阅）和账号所在国家，保存书面答复。
- [ ] 【你】完成 Stripe 账号验证，填好对账单上显示的名称和客服邮箱。
- [ ] 【你】在 Stripe 打开客户自助页面（Customer portal）的设置，允许取消订阅和更换银行卡，然后保存。测试和正式模式要分别设置。客户在会员页点 “Manage card subscription” 就会进入这里；没设好，客户就无法自己取消。
- [ ] 【你】在 Stripe 新建 webhook，API 版本选 `2024-06-20`，地址填 `https://tarawing.com/api/stripe/webhook`，并勾选这 9 个事件：

```
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
checkout.session.expired
invoice.paid
invoice.payment_failed
customer.subscription.deleted
charge.refunded
charge.dispute.created
```

- [ ] 【你】在网站的 Admin > Stripe 选模式，填 Secret key 和 Webhook signing secret，保存后点 “Check the saved key”。这个按钮只检查 Secret key，不检查 webhook。

## 第 6 步：Stripe 测试模式演练

测试模式下，只有你指定的账号能刷卡，其他客户看不到刷卡按钮。测试订单在 Admin > Orders 标有 “Test card, no real money”，不计入收入。但测试买到的会员和报告是真的生效的，所以演练后仍要退款。

- [ ] 【你】模式选 Test，用测试密钥和测试 webhook，在 “Accounts that may use test cards” 填你自己已注册的邮箱，勾选 “Take card payments”。
- [ ] 【你】用测试卡 `4242 4242 4242 4242` 完成下表。

| 操作 | 应该看到 |
|---|---|
| 买一份 29 美元深度解析 | 回到 tarawing.com，订单自动变成已付款 |
| 打开付款页后不付，直接返回 | 订单仍未付款，可以再付 |
| 用被拒的测试卡 `4000 0000 0000 0002` | 付款失败，订单仍未付款 |
| 买高级会员月付 9 美元 | 会员立即生效，会员页显示自动续费 |
| 已有续费会员时再买 VIP | 网站拒绝，并提示已有会员在续费 |
| 在 Admin > Products > Promotions 建一个减 5 美元的码，用没有会员也不在试用期的账号买深度解析时用上 | 付 24 美元，订单记着这个码 |
| 换一个没有会员的测试账号，用同一个码买高级会员月付 | 第一次付 4 美元，Stripe 里下次续费是 9 美元 |
| 点 “Manage card subscription” 取消 | 会员保留到本期结束，不再续费 |
| 客户申请退款，管理员退款 | Stripe 和网站都显示已退款；用过码的订单退款后，没过期的码可以再用 |

- [ ] 【你】在 Stripe 里看 webhook 记录，每一条都是成功（200）。
- [ ] 【你】**换成 Live 之前**，在 Admin > Orders 把测试订单全部退款（会员退款时会一起停掉测试订阅），再取消勾选 “Take card payments”。换成正式密钥后就退不了测试订单了。

## 第 7 步：完整走一次真实订单

- [ ] 【你】Stripe 换成 Live 模式、正式密钥和正式 webhook 的签名密钥（和测试的不同），打开刷卡。
- [ ] 【你】用一个普通客户账号买一份 9 美元的详细报告，用自己的卡付款。注册不满 7 天的账号看详细报告免费，所以要用注册超过 7 天的账号，或直接买深度解析。
- [ ] 【你】再买一份深度解析：付款 → 收到通知邮件 → AI 草稿 → 修改 → “Publish to customer” → 客户收到通知 → 打开报告 → 下载 PDF。
- [ ] 【你】退掉其中一笔，确认钱退回银行卡。Stripe 可能不退手续费，以账号页面为准。
- [ ] 【你】如果也开二维码：提交一笔，分别试 “Verify payment” 和 “Reject payment”。

## 第 8 步：条款和税务

- [ ] 【你】请律师看条款、退款规则和隐私页，条款还没有经过法律审核。重点是：7 天内未使用才能退款、自动续费的说明、占卜内容仅供参考的声明。
- [ ] 【你】请会计确认是否要登记和代收 GST 或其他国家的消费税。网站现在只显示一个总价，不单独计税，也不开税务发票。
- [ ] 【你】确认网站上写明了经营者名称和联系方式。
- [ ] 【你】看一遍会员页、条款、隐私页和 FAQ，价格和规则要与下表一致。

| 产品 | 美元 |
|---|---|
| 详细报告 / 深度解析 | 9 / 29 |
| 年度预测、关系报告：详细 / 深度 | 19 / 39 |
| 个人解读 | 89 |
| 咨询（目前关闭） | 89 |
| 高级会员：月 / 年 | 9 / 99 |
| VIP 会员：月 / 年 | 19 / 199 |

## 第 9 步：正式开放前后

- [ ] 【可代办】确认当天的数据库备份存在，并恢复到临时库检查过。
- [ ] 【你】开放第一周每天看 Admin > Overview 的警告、待核对订单和退款申请。
- [ ] 【你】每天看一次 Stripe 的争议（dispute）。有争议时网站也会报警，但答复要在 Stripe 里做，而且有期限。

## 出问题时怎么停

1. Admin > Stripe 取消勾选 “Take card payments”，不再接受新的刷卡付款。
2. Admin > Settings > Payment methods 取消勾选 Enabled，不再显示二维码。
3. 已有的订阅会**继续扣款**，要停就在 Stripe 里逐个取消。
4. 先关刷卡，不要先删密钥：没有密钥，网站就无法退款，也无法处理已有订阅的通知。

## 要知道的限制

- 改会员价格不影响已经用卡订阅的客户，他们按订阅时的价格续费，条款也是这样写的。想让老客户改付新价，只能请他们取消后重新订阅。
- 部分退款不支持，网站只能全额退款。
- 刷卡只用本地模拟服务测试过，第 6 步是第一次接触真正的 Stripe。
