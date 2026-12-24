/**
 * Deterministic report generation. Detailed reports stay non-AI, but include
 * question-aware guidance and produce a separate admin-only prompt for the
 * paid Deep Insights stage.
 */
'use strict';
const { deckOf, isWrittenByPerson } = require('../domain/readingTypes');
const { readReport } = require('../domain/reportDoc');
const { cardAnalysis, cardSummaryLines } = require('./cardReport');
const { chartDataLines } = require('./chartText');
const { buildDeepInsightsPrompt } = require('./deepInsightsPrompt');
const { forecastLines } = require('./forecastReport');
const { detailedAstrologyReport, simpleAstrologyReport } = require('./natalReport');
const { PAIRED_TYPES, pairedAnalysis, pairedSummaryLines } = require('./pairedChartReport');
const { FOCUS_GUIDANCE, detectQuestionFocus, reportShell } = require('./reportGuidance');
const { yearAnalysis, yearSummaryLines } = require('./yearReport');

const isCardReading = (reading) => !!deckOf(reading.type);

function simpleCardReport(reading) {
  const cards = reading.result_basic?.cards || [];
  const lead = reading.question
    ? `Here's a quick read on "${reading.question}":`
    : "Here's a quick read on your draw:";
  const options = { asked: !!reading.question, focus: detectQuestionFocus(reading.question) };
  return [lead, '', ...cardSummaryLines(reading.type, cards, options)].join('\n');
}

function simplePairedReport(reading) {
  const lead = reading.question
    ? `On "${reading.question}", here is what stands out:`
    : 'Here is what stands out:';
  return [lead, '', ...pairedSummaryLines(reading.result_basic)].join('\n');
}

function simpleYearReport(reading) {
  const lead = reading.question
    ? `On "${reading.question}", here is the shape of the year:`
    : 'Here is the shape of your year:';
  return [lead, '', ...yearSummaryLines(reading.result_basic)].join('\n');
}

function detailedCardReport(reading) {
  const cards = reading.result_basic?.cards || [];
  const focus = detectQuestionFocus(reading.question);
  const guidance = FOCUS_GUIDANCE[focus];
  const asked = !!reading.question;
  const label = !asked ? 'this situation' : guidance.label;
  const { heading, lines, central, action, point } = cardAnalysis(reading.type, cards, label, { asked, focus });

  return reportShell({
    reading,
    focus,
    direct: `${guidance.direct} The cards suggest that the quality of the next step matters more than forcing an immediate final answer.`,
    central,
    analysis: { heading, lines },
    action,
    point,
  });
}

function detailedPairedReport(reading, asOf) {
  const focus = detectQuestionFocus(reading.question);
  const guidance = FOCUS_GUIDANCE[focus];
  const { heading, lines, central } = pairedAnalysis(reading.result_basic);
  return reportShell({
    reading,
    focus,
    direct: `${guidance.direct} The chart contacts below show where to look first.`,
    central,
    analysis: { heading, lines: [...lines, ...forecastLines(reading, asOf)] },
  });
}

function detailedYearReport(reading, asOf) {
  const focus = detectQuestionFocus(reading.question);
  const guidance = FOCUS_GUIDANCE[focus];
  const { heading, lines, central } = yearAnalysis(reading.result_basic);
  return reportShell({
    reading,
    focus,
    direct: `${guidance.direct} The dates below show when each theme is at its strongest.`,
    central,
    analysis: { heading, lines: [...lines, ...forecastLines(reading, asOf)] },
  });
}

/** Both halves of the Deep Insights prompt, for an admin to read or copy. */
function buildDetailedAiPrompt(reading, options) {
  const { system, user } = buildDeepInsightsPrompt(reading, options);
  return `${system}\n\n${user}`;
}

/** `asOf` is the date progressions and returns look from. */
function generateDetailedReportBundle(reading, { asOf = new Date() } = {}) {
  const marked = isCardReading(reading)
    ? detailedCardReport(reading)
    : reading.type === 'astrology_natal'
      ? detailedAstrologyReport(reading, asOf)
      : PAIRED_TYPES.has(reading.type) ? detailedPairedReport(reading, asOf)
        : reading.type === 'astrology_yearly' ? detailedYearReport(reading, asOf) : null;
  if (!marked) throw new Error(`No detailed-report generator for reading type: ${reading.type}`);
  const { text: detailedReport, doc: detailedReportDoc } = readReport(marked);
  return {
    detailedReport,
    detailedReportDoc,
    aiPrompt: buildDetailedAiPrompt(reading, { asOf }),
  };
}

/** The stored report when there is one, otherwise a freshly generated one. */
function detailedReportBundleFor(reading) {
  if (reading.detailed_report) {
    return {
      detailedReport: reading.detailed_report,
      detailedReportDoc: reading.detailed_report_doc || null,
      aiPrompt: reading.ai_prompt || buildDetailedAiPrompt(reading),
    };
  }
  return generateDetailedReportBundle(reading);
}

const PERSONAL_NOTICE = [
  'Your question has been received.',
  '',
  'A personal reading is written by a person, not by software. Book it below; after your payment is verified the answer appears here, and you are notified.',
  '',
  'It is reflective guidance, not a prediction, diagnosis, legal opinion or financial instruction.',
].join('\n');

function markedSimpleReport(reading) {
  if (isWrittenByPerson(reading.type)) return PERSONAL_NOTICE;
  if (isCardReading(reading)) return simpleCardReport(reading);
  if (reading.type === 'astrology_natal') return simpleAstrologyReport(reading);
  if (PAIRED_TYPES.has(reading.type)) return simplePairedReport(reading);
  if (reading.type === 'astrology_yearly') return simpleYearReport(reading);
  throw new Error(`No simple-report generator for reading type: ${reading.type}`);
}

/** The free report as stored: plain text and its document. */
const simpleReportBundle = (reading) => readReport(markedSimpleReport(reading));
const generateSimpleReport = (reading) => simpleReportBundle(reading).text;

function generateDetailedReport(reading) {
  return generateDetailedReportBundle(reading).detailedReport;
}

module.exports = {
  buildDetailedAiPrompt,
  chartDataLines,
  detailedReportBundleFor,
  detectQuestionFocus,
  generateDetailedReport,
  generateDetailedReportBundle,
  generateSimpleReport,
  simpleReportBundle,
};
