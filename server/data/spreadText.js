'use strict';
// What each position asks of its card, for the detailed card report. Keyed by
// position name: the names in spreads.js, plus `Draw` for single cards.
// Layouts that share a name (Past, Present, Future) share its sentence.
const POSITION_ROLES = {
  Draw: 'This card is the central lens for the question.',

  Subject: 'This card names what the matter is about.',
  Modifier: 'This card colours or changes the Subject; read the two together as one phrase.',

  Past: 'This position shows what led to the situation.',
  Present: 'This position shows what is active now and can still be worked with.',
  Future: 'This position shows where things are heading from here; it is not settled.',

  'The Querent': 'This card stands for you, the person asking, as you are now.',
  'What Helps': 'This position shows support you can draw on.',
  'What Hinders': 'This position shows the obstacle in the way, which may not be obvious yet.',
  'The Foundation': 'This position shows what the situation rests on.',
  'The Outcome': 'This position shows where things head if the balance of help and hindrance stays as it is.',

  'Internal Influence': 'This position shows what is at work inside you.',
  'External Influence': 'This position shows what acts on the situation from outside.',
  Advice: 'This position suggests what to do; read it as guidance for action, not as an event.',
  'Likely Outcome': 'This position shows where things may lead if you act on the advice.',

  'Root Cause': 'This position shows where the situation began.',
  'Present State': 'This position shows how things stand now.',
  'Hidden Influence': 'This position suggests something not yet in view; treat it as a possibility to check, not an established fact.',
  'What Blocks You': 'This position shows what stands in your way.',
  'What Supports You': 'This position shows a resource you can lean on.',
  'Near Future': 'This position shows what is approaching.',
  'Deeper Lesson': 'This position shows what the situation is asking you to learn.',
  'Ultimate Outcome': 'This position shows the longer-range result the current course points toward; it remains open.',

  'Sun — Core Self': 'This card speaks to your identity and vitality.',
  'Moon — Emotions': 'This card speaks to your feelings and what you need to feel settled.',
  'Mercury — Mind & Communication': 'This card speaks to how you think and talk things through.',
  'Venus — Love & Values': 'This card speaks to what you care for and consider worthwhile.',
  'Mars — Drive & Conflict': 'This card speaks to how you act and where friction shows up.',
  'Jupiter — Growth & Luck': 'This card speaks to where there is room to grow and where opportunity may open.',
  'Saturn — Discipline & Limits': 'This card speaks to your duties, your limits, and where steadiness is asked of you.',
};

module.exports = { POSITION_ROLES };
