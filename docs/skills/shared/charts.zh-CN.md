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

- 太阳到冥王星的地心视黄经（回归黄道），1800 到 2200 年与 NASA JPL 相差约
  30 角秒以内（海王星、冥王星误差最大）。
- 凯龙星（仅 1900 到 2100 年）和平均北交点。平均交点永远逆行，它的逆行标记没有解读意义。
- `nodes`：平均北交点、平均南交点，以及供对照的真北交点（最多相差 2°）。报告、宫位和相位
  从不使用南交点和真交点。
- 上升点、中天和宫位**只在出生时间和地点都有时给出**。
- Placidus 宫位；极圈内改用整宫制。
- 星体与轴点之间的主要相位（北交点不参与，轴点之间不算），按容许度从紧到松排列。

| 相位 | 角度 | 本命容许度 | 行运容许度 | 合盘容许度 |
|---|---|---|---|---|
| 合 conjunction | 0° | 8° | 3° | 6° |
| 六合 sextile | 60° | 6° | 2° | 4° |
| 刑 square | 90° | 7° | 3° | 5° |
| 拱 trine | 120° | 8° | 3° | 5° |
| 冲 opposition | 180° | 8° | 3° | 6° |

## 解读

- 凡是影响结论的 `caveats` 都要说出来。没有出生时间时，说明月亮是按中午算的，
  并且没有上升点和宫位。
- 绝不推断或猜测上升点和宫位。
- 先读最紧的相位；容许度越小，分量越重。
- 星座措辞见 [zodiacTraits.js](../../../server/data/zodiacTraits.js)，行星、轴点和相位
  措辞见 [chartThemes.js](../../../server/data/chartThemes.js)。
- 星盘用来描述倾向和时机供人思考，不预言事件。

## 开发

### 代码位置

| 部分 | 文件 |
|---|---|
| 时间与时区 | `server/domain/astrology/time.js`、`timezone.js`、`historicalOffsets.js`、`zoneLookup.js`；数据由 `scripts/build-historical-zones.mjs` 生成 |
| 星体位置 | `ephemeris.js`（唯一使用 `astronomy-engine` 处）、`deltaT.js`、`chiron.js`、`lunarNode.js` |
| 轴点、宫位、相位 | `angles.js`、`houses/`、`aspects.js` |
| 星盘组装 | `chart.js`、`transit.js`、`synastry.js`、`composite.js`、`forecast.js`、`yearAhead.js` |
| 年运在主线程之外计算 | `server/services/computeService.js`、`server/workers/compute.js` |
| 报告文字 | `server/services/chartText.js`、`pairedChartReport.js`、`forecastReport.js`、`natalReport.js`、`yearReport.js`、`reportService.js` |
| 分享 | `server/services/shareService.js` |
| 界面 | `client/features/astrology/`、`client/app/(site)/astrology/page.tsx` |

### 必须遵守

- `server/domain/` 是纯计算，除自带数据文件外不做 IO。
- 没有出生时间和地点时，不输出上升点和宫位。
- 年运和关系报告的星盘在工作线程里计算，因为每次要占用大半秒。输入和结果必须能被结构化
  克隆。排队已满或计算超过 30 秒时，会请访客稍后再试。
- `longitude` 保留六位小数，后续计算从它开始；`degreeInSign` 两位，只用于显示。
- 旧结构保存的星盘（只有太阳、月亮、上升）必须仍能打开。
- 分享链接返回的任何星盘内容都要经过 `shareService.js`：不含出生时刻和时区。预览图只写星盘类型。

### 已知局限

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
