'use strict';
// What a customer reads in the list of their sign-ins: a browser and a kind of device,
// chosen from these names. The string the browser sent is never kept or shown.

// The first match counts: most browsers also call themselves Chrome or Safari.
const BROWSERS = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'], [/\bOPR\/|\bOPT\//, 'Opera'], [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'], [/\b(Chrome|CriOS)\//, 'Chrome'], [/\bSafari\//, 'Safari'],
];
const DEVICES = [
  [/\biPhone\b/, 'iPhone'], [/\biPad\b/, 'iPad'], [/\bAndroid\b/, 'Android'], [/\bWindows\b/, 'Windows'],
  [/\bCrOS\b/, 'Chromebook'], [/\bMacintosh\b/, 'Mac'], [/\bLinux\b/, 'Linux'],
];
const nameIn = (list, userAgent) => list.find(([pattern]) => pattern.test(userAgent))?.[1];

function deviceName(userAgent) {
  const sent = String(userAgent || '');
  const [browser, device] = [nameIn(BROWSERS, sent), nameIn(DEVICES, sent)];
  if (!browser && !device) return 'Unknown browser';
  return device ? `${browser || 'A browser'} on ${device}` : browser;
}

module.exports = { deviceName };
