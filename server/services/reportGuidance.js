'use strict';
// What every detailed report shares: the topic of the question, the guidance and
// steps for that topic, and the order of the sections.
const { heading: mark } = require('../domain/reportDoc');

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

module.exports = { FOCUS_GUIDANCE, detectQuestionFocus, reportShell };
