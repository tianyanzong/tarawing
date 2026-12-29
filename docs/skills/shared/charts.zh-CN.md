# 出生数据与星盘计算

本命盘、行运、未来一年、合盘四个 skill 共用。

## 一个人的输入

| 字段 | 规则 |
|---|---|
| `birthDate` | 必填，真实存在的日期，`YYYY-MM-DD`，年份 1800 到 2200（对方的出生日期和行运日期相同） |
| `birthTime` | 选填，24 小时制 `HH:mm`；不填按中午计算 |
| `latitude`、`longitude` | 选填；东经、北纬为正 |
| `timeZone` | 选填，IANA 时区名 |
| `timezoneOffsetMinutes` | 选填，相对 UTC 向东的分钟数，-720 到 840 |

换算钟表时间时，先用手填的偏移；没有就用选定的时区；再没有就用出生地时区（含历史
夏令时）；都没有则按 UTC 读。因拨钟而不存在或出现两次的时刻会写进 `caveats`。

1972 年以前，Node 自带的数据把一些国家的历史并入了邻国（荷兰用了比利时的，瑞典用了
德国的）；`data/historicalZones.json` 修正这些时区。给出出生时间时，还有两种情况会在
`caveats` 里提问：出生地属于 `Asia/Urumqi`（当地很多记录用北京时间）；没有选定时区，
且坐标约 25 公里内有当天钟点不同的时区。

## 计算内容

- 太阳到冥王星以及凯龙星的地心视黄经（回归黄道），取自 NASA JPL DE441 制成的星历表，
  1800 到 2200 年与 JPL 相差 1 角秒以内。
- 平均北交点。它永远逆行，它的逆行标记没有解读意义。
- `nodes`：平均北交点、平均南交点，以及供对照的真北交点（最多相差 2°）。报告、宫位和相位
  从不使用南交点和真交点。
- 上升点、中天和宫位**只在出生时间和地点都有时给出**。
- Placidus 宫位；极圈内（约 66.56° 以上）改用整宫制，并标记 `houses.houseSystemFallback: true`。
  旧盘没有这个标记，看 `system` 即可。
- 星体与轴点之间的主要相位（北交点不参与，轴点之间不算），按容许度从紧到松排列。

| 相位 | 角度 | 行运容许度 | 合盘容许度 |
|---|---|---|---|
| 合 conjunction | 0° | 3° | 6° |
| 六合 sextile | 60° | 2° | 4° |
| 刑 square | 90° | 3° | 5° |
| 拱 trine | 120° | 3° | 5° |
| 冲 opposition | 180° | 3° | 6° |

本命盘以及回归盘、组合盘的容许度按星体分组：

| 相位 | 日月 | 水金火 | 木土 | 天海冥、凯龙 | 上升、天顶 |
|---|---|---|---|---|---|
| 合、冲 | 8° | 7° | 6° | 5° | 6° |
| 拱 | 8° | 6° | 6° | 5° | 5° |
| 刑 | 7° | 6° | 6° | 5° | 5° |
| 六合 | 5° | 4° | 4° | 3° | 3° |

推运的各种相位都用 1°。所有容许度都是 `server/domain/astrology/orbs.js` 里的数据：每种相位按星体
分组各有一个数值；行运、合盘和推运目前各组相同。两个星体取较宽的一个；
出相位可以按比例收紧（目前不收紧）。

`phase` 由两个星体当时的运动得出（已含逆行）：容许度正在缩小为 `applying`（入相位），正在变大为
`separating`（出相位）。以下情况为 `null`：

- 本命盘内涉及轴点的相位，以及合盘和组合盘的相位（两张盘不在同一时刻）；
- 没有出生时间或行运时间，或时区未知，而可能时段的开头、中间和结尾判断不一致。

行运和推运中，本命盘视为静止，所以涉及本命轴点也有 `phase`。更早保存的盘没有这个字段。

## 解读

- 凡是影响结论的 `caveats` 都要说出来。没有出生时间时，说明月亮是按中午算的，
  并且没有上升点和宫位。
- 绝不推断或猜测上升点和宫位。
- 先读最紧的相位；容许度越小，分量越重。
- 入相位还在增强，出相位正在减弱。行星可能在到达精确角度之前就转为逆行，所以不要保证入相位
  一定会成为精确相位；转为顺行后也可能重新回到已经出相的相位，所以不要说它已经过去。没有 `phase` 时不要提。
- 星座措辞见 [zodiacTraits.js](../../../server/data/zodiacTraits.js)，行星、轴点和相位
  措辞见 [chartThemes.js](../../../server/data/chartThemes.js)。
- 星盘用来描述倾向和时机供人思考，不预言事件。

## 开发

### 代码位置

| 部分 | 文件 |
|---|---|
| 时间与时区 | `server/domain/astrology/time.js`、`timezone.js`、`historicalOffsets.js`、`zoneLookup.js`；数据由 `scripts/build-historical-zones.mjs` 生成 |
| 星体位置 | `ephemerisTable.js`（JPL 星历表，数据由 `scripts/build-ephemeris.mjs` 生成）、`ephemeris.js`（唯一使用 `astronomy-engine` 处：地球自转、月球轨道、表外日期）、`deltaT.js`、`lunarNode.js` |
| 轴点、宫位、相位 | `angles.js`、`houses/`、`aspects.js`、`orbs.js` |
| 星盘组装 | `chart.js`、`transit.js`、`synastry.js`、`composite.js`、`forecast.js`、`yearAhead.js` |
| 年运在主线程之外计算 | `server/services/computeService.js`、`server/workers/compute.js` |
| 报告文字 | `server/services/chartText.js`、`pairedChartReport.js`、`forecastReport.js`、`natalReport.js`、`yearReport.js`、`reportService.js` |
| 分享 | `server/services/shareService.js` |
| 界面 | `client/features/astrology/`、`client/app/(site)/astrology/page.tsx` |

### 必须遵守

- `server/domain/` 是纯计算，除自带数据文件外不做 IO。
- 没有出生时间和地点时，不输出上升点和宫位。
- 年运和关系报告的星盘在工作线程里计算，因为每次最多要占用约十分之一秒。输入和结果必须能被结构化
  克隆。排队已满或计算超过 30 秒时，会请访客稍后再试。
- `longitude` 保留六位小数，后续计算从它开始；`degreeInSign` 两位，只用于显示。
- 旧结构保存的星盘（只有太阳、月亮、上升）必须仍能打开。
- 分享链接返回的任何星盘内容都要经过 `shareService.js`：不含出生时刻和时区。预览图只写星盘类型。

### 已知局限

- 表外日期（1799 年末以前、2202 年初以后）由 `astronomy-engine` 计算，误差可达约 30 角秒。
  行星贴近太阳时光线偏折变化很急，星历表误差最多 0.9 角秒。
- 凯龙的轨道本身就没那么准：JPL 给出的不确定度在 1800 年前后最多约 2 角秒，1900 年以后不到 1 角秒。
- 已保存的盘不会重算，保留起盘时的相位和容许度。
- 出生时间最多精确到分钟：1 分钟相当于上升点约 15 角分、月亮约 33 角秒。
- 时区边界在国境附近是近似的；25 公里提示能找出约三分之二会得到另一个钟点的城市。
- tz 项目自己说明，1970 年以前的历史不如之后可靠。
- 分享出去的行星位置仍能大致看出出生时间段。
- 返照盘按出生地起盘；没有推运轴点，也没有组合盘宫位。

### 测试

`tests/server/astrologyService.test.js`、`aspects.test.js`、`houses.test.js`、
`ephemeris.test.js`、`deltaT.test.js`、`swissReference.test.js`、`timezone.test.js`、
`pairedCharts.test.js`、`pairedChartReport.test.js`、`forecast.test.js`、
`yearAhead.test.js`、`wheel.test.js`、`computeService.test.js`、`places.test.js`；
`tests/client/wheelGeometry.test.ts`；浏览器测试 `tests/client/e2e/chart.spec.ts`、
`paired.spec.ts`、`year.spec.ts`、`birthplace.spec.ts`、`sharePreview.spec.ts`。

出生地可以按城市名搜索（`server/domain/places.js`，GeoNames 数据，服务启动时读入内存）。它只填经纬度和时区，星盘仍然由这些数值计算。

星盘解读的 PDF 开头有星盘圆图，由 `server/services/pdfWheel.js` 根据保存的结果绘制，样式与网页圆图（`client/features/astrology/ChartWheel.tsx`）一致，改动时两边要一起改。
