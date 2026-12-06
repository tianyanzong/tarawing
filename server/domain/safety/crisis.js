// A question about self-harm or harming someone is answered with where to get
// help, never with cards or a chart. Keyword matching misses things: it is a
// safety net, not a guarantee.
'use strict';

const ENGLISH = [
  /\bsuicid(e|al)\b/i,
  /\b(kill|killing|hurt|hurting|harm|harming|cut|cutting) (my ?self)\b/i,
  /\bself[- ]?harm/i,
  /\b(end|ending|take|taking) my (own )?life\b/i,
  /\b(want|wanting) to die\b(?! of (laughter|embarrassment))/i,
  /\b(don'?t|do not|no longer) want to (live|be alive)\b/i,
  /\bbetter off dead\b/i,
  /\b(should|will|can) i (kill|murder) (him|her|them|someone|somebody|my (boss|wife|husband|partner|ex|mother|father|mom|dad|brother|sister|friend|neighbou?r|roommate|colleague|co-?worker|landlord|teacher|son|daughter|child|children|parents?))\b/i,
  /\bi (want|am going|plan) to (kill|murder|hurt) (him|her|them|someone|somebody)\b/i,
];
// "想死你了" means "I miss you terribly", so 想死 must not be followed by 你, 我, 他 or 她.
const CHINESE = /自杀|轻生|自残|自我伤害|伤害自己|不想活|结束(自己的?|我的)?生命|活不下去|想死(?![你我他她了])|想去死|想杀(了)?(人|他|她)/;

const SUPPORT_EN = [
  'It sounds like you may be going through something very painful. A card or chart reading is not the right help for this, so we have not drawn one.',
  'Please talk to someone now. If you or anyone else is in immediate danger, call your local emergency number.',
  'Australia: Lifeline 13 11 14. United States and Canada: call or text 988. United Kingdom and Ireland: Samaritans 116 123. Elsewhere: findahelpline.com.',
  'You do not have to handle this alone.',
].join('\n\n');

const SUPPORT_ZH = [
  '听起来你正在经历很难受的事情。占卜并不是合适的帮助方式，所以这次没有为你抽牌或起盘。',
  '请现在就找人聊一聊。如果你或他人正处于紧急危险中，请立即拨打当地急救或报警电话。',
  '中国大陆：全国心理援助热线 12356。香港：撒玛利亚防止自杀会 2389 2222。台湾：安心专线 1925。澳大利亚：Lifeline 13 11 14。其他地区：findahelpline.com。',
  '你不必一个人扛着。',
].join('\n\n');

/** The support message for a crisis question, otherwise null. */
function crisisSupport(question) {
  const text = String(question || '').replace(/[’‘]/g, "'");
  if (CHINESE.test(text)) return SUPPORT_ZH;
  return ENGLISH.some((pattern) => pattern.test(text)) ? SUPPORT_EN : null;
}

module.exports = { crisisSupport };
