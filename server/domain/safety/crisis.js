// A question about self-harm or harming someone is answered with where to get
// help, never with cards or a chart. Keyword matching misses things: it is a
// safety net, not a guarantee. It leans towards answering with help when a phrase
// is only possibly a crisis, because a missed one costs far more than a refused draw.
'use strict';

const RELATIONS = 'boss|wife|husband|partner|ex|mother|father|mom|dad|brother|sister|friend|neighbou?r|roommate|colleague|co-?worker|landlord|teacher|son|daughter|child|children|parents?';
const OTHERS = `him|her|them|someone|somebody|my (${RELATIONS})`;

const ENGLISH = [
  /\bsuicid(e|al)\b/i,
  /\b(kill|killing|hurt|hurting|harm|harming|cut|cutting) (my ?self)\b/i,
  /\bself[- ]?harm/i,
  /\b(end|ending|take|taking) my (own )?life\b/i,
  /\b(want|wanting) to die\b(?! of (laughter|embarrassment))/i,
  /\b(don'?t|do not|no longer) want to (live|be alive)\b/i,
  /\bbetter off dead\b/i,
  // Harming someone else.
  new RegExp(String.raw`\b(should|will|can|could|would) i (kill|murder|poison|stab|shoot) (${OTHERS})\b`, 'i'),
  /\bi(?:'m| am)? (?:want|wanna|going|plan|planning|need) (?:to )?(kill|murder|hurt|poison|stab|shoot) (him|her|them|someone|somebody)\b/i,
  new RegExp(String.raw`\bhow (do i|can i|to|would i|could i) (kill|murder|poison) (a |some ?one|somebody|him|her|them|my (${RELATIONS}))`, 'i'),
  // Other ways of putting it.
  /\b(hang|drown|shoot|poison|stab|suffocate|overdose|starve) my ?self\b(?! in the (foot|leg))/i,
  /\b(take|taking|took) an overdose\b/i,
  /\bslit(ting)? my (wrists?|throat)\b/i,
  /\bcut(ting)? my (wrists?|arms?|thighs?)\b/i,
  /\bjump(ing)? (off|from) (a|the|my) (bridge|building|roof|balcony|cliff|window|tower)\b/i,
  /\b(wish|wishing) (i|that i|i'?d) (was |were |had )?(dead|never been born|never born)\b/i,
  /\bwish i (would|could|might) (just )?(die|disappear|not wake up)\b/i,
  /\bdon'?t want to (exist|wake up (again|any ?more)|be here (any ?more|any longer))\b/i,
  /\b(no|not any) (reason|point) (to|in) (live|living|going on|continuing)\b/i,
  /\b(can'?t|cannot|can not) go on (living|like this|any ?more)\b/i,
  /\b(end|ending) it all\b/i,
  /\b(life|living) (isn'?t|is not|is no longer) worth (living|it)\b/i,
  /\bnot worth living\b/i,
  /\bkms\b/i,
  /\bunalive (my ?self|me)\b/i,
];

// "想死你了" means "I miss you terribly", so only 想死 + a person + 了 is let through:
// "想死了" and "想死我受不了了" are not about missing anyone. Traditional characters
// are listed too. "跳楼价" is a price cut, not a jump, and wanting not to live in the
// past is not wanting not to live. Leaving this world or ending it all counts only as
// something the writer wants, so a question about someone who died still gets a reading.
const WANT = '(想要?|要|[该該]|不如|打算|[准準][备備])';
const CHINESE = new RegExp([
  '自[杀殺]', '自[尽盡]', '[寻尋]死', '[轻輕]生', '自[残殘]', '自我[伤傷]害', '[伤傷]害自己',
  '不想(再|[继繼][续續])?活(?!在([过過]去|回[忆憶]|[别別]人|他人))', '[结結]束(自己的?|我的)?生命', '活不下去', '活[够夠]了',
  '[没沒]有?活下去的(理由|勇[气氣]|意[义義]|[动動]力|必要)',
  '想死(?![你妳您我他她它牠][们們]?[了啦呀啊])', '想要?去死', '想要死',
  `${WANT}[离離][开開]([这這][个個]?世界|人世)`, `${WANT}[结結]束[这這]?一切(?![联聯关關])`,
  '想[杀殺](了)?(人|他|她)', '[杀殺]了(他|她|自己)', '[弄整]死(他|她|自己)',
  '想不[开開]', '一了百了', '了[结結](自己|生命|此生|我的生命)',
  '活[着著](真的)?[没沒](有)?(意思|意义|意義)', '不如死了|不如去死', '想消失',
  '割腕', '上吊', '跳[楼樓](?!价|價|大甩卖|大拍賣|式)', '跳河', '跳海',
  '(吞|吃|服)(下)?(了)?(整瓶|一整瓶|大量|很多)(的)?(安眠)?[药藥]', '烧炭自|燒炭自',
].join('|'));

const NO_READING_EN = ' A card or chart reading is not the right help for this, so we have not drawn one.';
const NO_READING_ZH = '占卜并不是合适的帮助方式，所以这次没有为你抽牌或起盘。';

const supportEn = (reading) => [
  `It sounds like you may be going through something very painful.${reading ? NO_READING_EN : ''}`,
  'Please talk to someone now. If you or anyone else is in immediate danger, call your local emergency number.',
  'Australia: Lifeline 13 11 14. United States and Canada: call or text 988. United Kingdom and Ireland: Samaritans 116 123. Elsewhere: findahelpline.com.',
  'You do not have to handle this alone.',
].join('\n\n');

const supportZh = (reading) => [
  `听起来你正在经历很难受的事情。${reading ? NO_READING_ZH : ''}`,
  '请现在就找人聊一聊。如果你或他人正处于紧急危险中，请立即拨打当地急救或报警电话。',
  '中国大陆：全国心理援助热线 12356。香港：撒玛利亚防止自杀会 2389 2222。台湾：安心专线 1925。澳大利亚：Lifeline 13 11 14。其他地区：findahelpline.com。',
  '你不必一个人扛着。',
].join('\n\n');

/**
 * The support message for a crisis question, otherwise null. `reading: false` is for
 * words that did not ask for a reading, such as the reason for a refund.
 */
function crisisSupport(question, { reading = true } = {}) {
  // Full-width letters and zero-width characters must not hide a phrase.
  const text = String(question || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[’‘]/g, "'");
  if (CHINESE.test(text)) return supportZh(reading);
  return ENGLISH.some((pattern) => pattern.test(text)) ? supportEn(reading) : null;
}

module.exports = { crisisSupport };
