/**
 * Deterministic report generation. Detailed reports stay non-AI, but include
 * question-aware guidance and produce a separate admin-only prompt for the
 * paid Deep Insights stage.
 */
'use strict';
const { ASPECT_NOTES, PLANET_THEMES, POINT_THEMES } = require('../data/chartThemes');
const { ZODIAC_TRAITS, elementPairNote } = require('../data/zodiacTraits');
const { isWrittenByPerson } = require('../data/categories');
const { cardAnalysis, cardSummaryLines } = require('./cardReport');
const { buildDeepInsightsPrompt } = require('./deepInsightsPrompt');
const { heading: mark, readReport } = require('../domain/reportDoc');
const {
  HOUSE_SYSTEMS, aspectName, chartDataLines, isNotablyRetrograde,
} = require('./chartText');
const { PAIRED_TYPES, pairedAnalysis, pairedSummaryLines } = require('./pairedChartReport');
const { forecastLines } = require('./forecastReport');
const { yearAnalysis, yearSummaryLines } = require('./yearReport');

const CARD_TYPES = new Set([
  'tarot', 'lenormand', 'playing_cards',
  'lenormand_pair', 'holy_triangle', 'gypsy_cross', 'hexagram', 'solomon_star', 'seven_planets',
]);

const FOCUS_GUIDANCE = {
  relationships: {
    label: 'relationships and communication',
    direct: 'Focus less on guessing the other person and more on making the need, boundary, or invitation clear enough to be answered.',
    practical: 'Name what you actually want, then create room for the other person to respond honestly. A useful relationship decision should reduce ambiguity without demanding a guaranteed outcome.',
    actions: [
      'Write one sentence that states your need without blaming the other person.',
      'Ask one direct question instead of testing the relationship indirectly.',
      'Notice whether the response creates more honesty, safety, and mutuality.',
    ],
  },
  career: {
    label: 'work, career, and the project',
    direct: 'Treat this as a question about direction, constraints, and the next visible commitment rather than a prediction of guaranteed success.',
    practical: 'Separate what is genuinely within your control from what depends on another person, an organisation, or timing. Choose an action that creates useful evidence rather than only more analysis.',
    actions: [
      'Define the smallest useful next step you could finish within seven days.',
      'Write down the cost, benefit, and reversibility of the current option.',
      'Speak to one person who can give you concrete information rather than reassurance alone.',
    ],
  },
  money: {
    label: 'material resources and financial pressure',
    direct: 'Look for the practical constraint underneath the worry, then choose a response that protects both your options and your boundaries.',
    practical: 'This reading is not financial advice. Use it to clarify priorities, gather accurate numbers, and decide which choice has the least irreversible risk.',
    actions: [
      'List the facts you know separately from the fears you are carrying.',
      'Identify the smallest decision that protects your essential commitments.',
      'Ask a qualified professional before making a high-impact financial commitment.',
    ],
  },
  wellbeing: {
    label: 'personal wellbeing and sustainable pace',
    direct: 'The useful question is not whether you can push harder, but what kind of support, boundary, or recovery time would make the next step sustainable.',
    practical: 'This is reflective guidance, not medical advice. Look for patterns around energy, pressure, and support, and involve a qualified professional if health or safety is involved.',
    actions: [
      'Notice one obligation that is draining more energy than it returns.',
      'Choose one recoverable boundary to protect this week.',
      'Reach out to an appropriate professional or trusted person if the pressure feels unsafe.',
    ],
  },
  transition: {
    label: 'change and transition',
    direct: 'This is a question of transition: something needs to be released or renegotiated before the next chapter has room to become real.',
    practical: 'Do not confuse movement with progress. Decide what must end, what can continue in a different form, and what evidence you need before making the larger change.',
    actions: [
      'Name what you are leaving behind, not only what you hope to gain.',
      'Test the new direction with a reversible experiment.',
      'Set a date to review what the experiment taught you.',
    ],
  },
  decision: {
    label: 'a decision between competing options',
    direct: 'A reading does not remove the need to choose. It highlights the values, costs, and likely consequences that deserve to shape the choice.',
    practical: 'Compare the options by what they ask you to sacrifice, how reversible they are, and whether they move you toward the life you are actually trying to build.',
    actions: [
      'Write the strongest case for each option without arguing against it.',
      'Mark which consequences are reversible and which are not.',
      'Choose the next reversible experiment that gives you better information.',
    ],
  },
  general: {
    label: 'the situation behind your question',
    direct: 'A reading is less useful as a yes-or-no verdict than as a map of what you can respond to more deliberately.',
    practical: 'Turn the reading into one concrete action, one boundary, and one question you are willing to answer honestly before repeating the same pattern.',
    actions: [
      'Choose one action that can be completed without waiting for perfect certainty.',
      'Write down what would count as meaningful evidence of change.',
      'Review the result after seven days before asking again.',
    ],
  },
};

function detectQuestionFocus(question = '') {
  const q = String(question).toLowerCase();
  if (/\b(health|wellbeing|well-being|sleep|energy|anxiety|burnout|body)\b/.test(q)) return 'wellbeing';
  // A business partner is work, not romance, so it is settled first.
  if (/\bbusiness partner\b/.test(q)) return 'career';
  if (/\b(relationship|partner|love|marriage|dating|friend|family|communication|boyfriend|girlfriend|husband|wife|ex|crush)\b/.test(q)) return 'relationships';
  if (/\b(job|career|work|business|project|manager|colleague|coworker|promotion|role|boss|interview|team|job offer|study|exam)\b/.test(q)) return 'career';
  if (/\b(money|finance|financial|debt|income|salary|budget|rent|invest|savings|loan|afford|pay(?! attention)|price|mortgage)\b/.test(q)) return 'money';
  if (/\b(move|moving|leave|leaving|change|changing|transition|start over|new chapter|ending)\b/.test(q)) return 'transition';
  if (/(should i .*(choose|accept|leave|stay|start|end)|choose|choice|option|decide|decision)/.test(q)) return 'decision';
  return 'general';
}

function simpleCardReport(reading) {
  const cards = reading.result_basic?.cards || [];
  const lead = reading.question
    ? `Here's a quick read on "${reading.question}":`
    : "Here's a quick read on your draw:";
  const options = { asked: !!reading.question, focus: detectQuestionFocus(reading.question) };
  return [lead, '', ...cardSummaryLines(reading.type, cards, options)].join('\n');
}

const TENSE = new Set(['square', 'opposition']);
const FLOWING = new Set(['trine', 'sextile']);

/** How this chart's Sun and Moon stand to each other, from its own aspects. */
function sunMoonAspect(chart) {
  const pair = (aspect) => [aspect.a, aspect.b].sort().join() === 'Moon,Sun';
  return (chart.aspects || []).find(pair)?.type || null;
}

/** Report lines for everything beyond the Sun, Moon and Ascendant. */
function extendedChartLines(chart) {
  const lines = [];
  if (chart.midheaven) {
    lines.push(`${chart.midheaven.sign} Midheaven at ${chart.midheaven.degreeInSign}° — the direction your public work tends to take.`);
  }
  for (const planet of chart.planets || []) {
    const theme = PLANET_THEMES[planet.body];
    if (!theme) continue;
    const house = planet.house ? `, house ${planet.house}` : '';
    const retrograde = isNotablyRetrograde(planet) ? ' (retrograde: turned inward or revisited)' : '';
    lines.push(`${planet.body} in ${planet.sign}${house}${retrograde} — ${theme}: here that tends to be ${ZODIAC_TRAITS[planet.sign]?.trait || 'distinctly itself'}.`);
  }
  // Only the tightest few: a full list would bury what stands out.
  for (const aspect of (chart.aspects || []).slice(0, 5)) {
    lines.push(`${aspectName(aspect)} (orb ${aspect.orb}°) — ${ASPECT_NOTES[aspect.type]}.`);
  }
  if (chart.houses) lines.push(`Houses are calculated with the ${HOUSE_SYSTEMS[chart.houses.system]} system.`);
  return lines;
}

function simpleAstrologyReport(reading) {
  const chart = reading.result_basic || {};
  const trait = (point) => ZODIAC_TRAITS[point.sign]?.trait || 'a sign in its own right';
  const parts = [];
  if (chart.sun) parts.push(`Sun in ${chart.sun.sign} — ${trait(chart.sun)}. This is the core of how you act and what you aim at.`);
  if (chart.moon) parts.push(`Moon in ${chart.moon.sign} — ${trait(chart.moon)}. This is what you need in order to feel settled.`);
  if (chart.ascendant) parts.push(`Ascendant in ${chart.ascendant.sign} — ${trait(chart.ascendant)}. This is the first impression you tend to give.`);
  if (chart.sun && chart.moon) {
    parts.push(`Sun and Moon together: ${elementPairNote(ZODIAC_TRAITS[chart.sun.sign]?.element, ZODIAC_TRAITS[chart.moon.sign]?.element)}.`);
  }
  const closest = (chart.aspects || []).slice(0, 3);
  if (closest.length) {
    parts.push('', mark('CLOSEST ASPECTS'), ...closest.map(
      (aspect) => `${aspectName(aspect)} — ${ASPECT_NOTES[aspect.type]}. It concerns ${POINT_THEMES[aspect.a] || aspect.a} and ${POINT_THEMES[aspect.b] || aspect.b}.`,
    ));
  }
  if (chart.caveats?.length) parts.push('', mark('WHAT LIMITS THIS READING'), ...chart.caveats);
  const lead = reading.question
    ? `On "${reading.question}", here's what your chart offers at a glance:`
    : "Here's what your chart offers at a glance:";
  return [lead, '', ...parts].join('\n');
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

function reflectionQuestions(focus) {
  if (focus === 'relationships') return [
    'What do I need to say plainly instead of hoping the other person will infer?',
    'What response would tell me that this connection is becoming more honest?',
    'Which boundary would I keep even if the other person disagreed?',
  ];
  if (focus === 'career') return [
    'What outcome am I actually responsible for, and what depends on other people?',
    'Which next step would create useful evidence rather than only more planning?',
    'What would make this decision reversible if it turned out badly?',
  ];
  if (focus === 'money') return [
    'Which numbers or commitments do I need to verify before choosing?',
    'What irreversible risk am I trying to avoid?',
    'Where would independent professional advice materially change the decision?',
  ];
  if (focus === 'wellbeing') return [
    'What is currently asking for recovery rather than more effort?',
    'Which support or professional resource would be appropriate here?',
    'What boundary would make the next week more sustainable?',
  ];
  return [
    'What am I avoiding naming about this situation?',
    'Which action is mine to take, regardless of what anyone else decides?',
    'What evidence would show me that the pattern has genuinely changed?',
  ];
}

const firstSentence = (text) => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] || text;

function reportShell({ reading, focus, direct, central, analysis, action, point }) {
  const guidance = FOCUS_GUIDANCE[focus];
  // What this draw suggests comes first; the question's own steps follow.
  const actions = action ? [action, ...guidance.actions.slice(0, 2)] : guidance.actions;
  const questions = reflectionQuestions(focus);
  return [
    mark('IN SHORT'),
    `Main point: ${point || firstSentence(central)}`,
    `First step: ${actions[0]}`,
    '',
    mark('DIRECT RESPONSE'),
    ...(reading.question ? [`You asked: "${reading.question}"`] : []),
    direct,
    '',
    mark('CENTRAL PATTERN'),
    central,
    '',
    mark(analysis.heading),
    ...analysis.lines,
    '',
    mark('PRACTICAL GUIDANCE'),
    guidance.practical,
    '',
    mark('NEXT 7 DAYS'),
    ...actions.map((step, index) => `${index + 1}. ${step}`),
    '',
    mark('QUESTIONS TO REFLECT ON'),
    ...questions.map((item) => `- ${item}`),
    '',
    mark('IMPORTANT BOUNDARY'),
    'This is reflective guidance, not a prediction, diagnosis, legal opinion, or financial instruction. You remain responsible for choices that affect your health, money, relationships, and legal obligations.',
  ].join('\n');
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

/** The central pattern of a birth chart, worded after its own Sun-Moon relationship. */
function natalPattern(chart, label, focus) {
  if (!chart.sun || !chart.moon) {
    return {
      central: 'The available chart points are a lens on how you tend to approach things, not a fixed verdict.',
      closing: 'Use the chart as a lens rather than a verdict.',
    };
  }
  const subject = !label || focus === 'general' ? '' : `For a question about ${label}, `;
  const start = `The chart combines the Sun in ${chart.sun.sign} with the Moon in ${chart.moon.sign}. Read together,`;
  const sentence = (text) => `${subject}${subject ? text : text[0].toUpperCase() + text.slice(1)}`;
  const aspect = sunMoonAspect(chart);
  if (TENSE.has(aspect)) {
    return {
      central: `${start} with the two in ${aspect}, this points to a tension between the way you want to act in the world and the way you need to feel secure. ${sentence('that tension is the central clue: a sustainable decision has to satisfy both, not only the more visible impulse.')}`,
      closing: 'Your chart suggests that the answer becomes clearer when you stop treating your first instinct and emotional need as competing answers.',
    };
  }
  if (FLOWING.has(aspect) || aspect === 'conjunction') {
    const how = aspect === 'conjunction'
      ? 'what you want and what you need act as one'
      : 'the way you want to act and the way you need to feel secure can support each other';
    return {
      central: `${start} with the two in ${aspect}, ${how}. ${sentence('that agreement is something to build on, and to check rather than assume.')}`,
      closing: 'Your chart suggests your instinct and your emotional needs can pull the same way here.',
    };
  }
  const note = elementPairNote(ZODIAC_TRAITS[chart.sun.sign]?.element, ZODIAC_TRAITS[chart.moon.sign]?.element);
  return {
    central: `${start} the mix is ${note}. ${sentence('notice which of the two is speaking before you decide.')}`,
    closing: 'Your chart shows how you tend to approach this; it is not a verdict.',
  };
}

function detailedAstrologyReport(reading, asOf) {
  const chart = reading.result_basic || {};
  const focus = detectQuestionFocus(reading.question);
  const guidance = FOCUS_GUIDANCE[focus];
  const lines = [];
  if (chart.sun) {
    const trait = ZODIAC_TRAITS[chart.sun.sign];
    lines.push(`${chart.sun.sign} Sun at ${chart.sun.degreeInSign}° — your core identity tends to be ${trait?.trait || 'distinctly itself'}, expressed through a ${trait?.modality || ''} ${trait?.element || ''} style.`);
  }
  if (chart.moon) {
    const trait = ZODIAC_TRAITS[chart.moon.sign];
    lines.push(`${chart.moon.sign} Moon at ${chart.moon.degreeInSign}° — your emotional style tends to be ${trait?.trait || 'distinctly your own'}.`);
  }
  if (chart.sun && chart.moon) {
    lines.push(`Sun and Moon together: ${elementPairNote(ZODIAC_TRAITS[chart.sun.sign]?.element, ZODIAC_TRAITS[chart.moon.sign]?.element)}. For your ${chart.sun.sign} Sun and ${chart.moon.sign} Moon, the practical task is to align what you consciously want with what you emotionally need.`);
  }
  if (chart.ascendant) {
    const trait = ZODIAC_TRAITS[chart.ascendant.sign];
    lines.push(`${chart.ascendant.sign} Ascendant at ${chart.ascendant.degreeInSign}° — this is the approach others are most likely to encounter first: ${trait?.trait || 'a particular outward style'}.`);
  }
  lines.push(...extendedChartLines(chart));
  if (Array.isArray(chart.caveats) && chart.caveats.length) {
    lines.push(`Chart caveat: ${chart.caveats.join(' ')}`);
  }
  if (chart.planetsNote) lines.push(chart.planetsNote);
  lines.push(...forecastLines(reading, asOf));

  const { central, closing } = natalPattern(chart, reading.question ? guidance.label : null, focus);

  return reportShell({
    reading,
    focus,
    direct: `${guidance.direct} ${closing}`,
    central,
    analysis: {
      heading: 'CHART-POINT GUIDANCE',
      lines,
    },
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
  const marked = CARD_TYPES.has(reading.type)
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
  if (CARD_TYPES.has(reading.type)) return simpleCardReport(reading);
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
