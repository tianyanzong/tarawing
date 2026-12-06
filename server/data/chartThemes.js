// What each body and aspect is read as, in Tarawing's own words.
'use strict';

const PLANET_THEMES = {
  Mercury: 'how you think and put things into words',
  Venus: 'what you value and how you draw close',
  Mars: 'how you act, push and defend',
  Jupiter: 'where you look for growth and meaning',
  Saturn: 'where patience and structure are asked of you',
  Uranus: 'where you need room to break the pattern',
  Neptune: 'where you imagine, idealise and blur edges',
  Pluto: 'where change runs deep and control matters',
  Chiron: 'where an old sore spot can become something you help others with',
  'North Node': 'the unfamiliar direction that asks you to stretch',
};

const ASPECT_NOTES = {
  conjunction: 'these two act as one, for better focus and less distance',
  sextile: 'an opening between them that rewards a small deliberate effort',
  square: 'a friction between them that asks for a conscious adjustment',
  trine: 'an easy flow between them that is worth not taking for granted',
  opposition: 'a pull between two ends that calls for balance rather than a winner',
};

// The Sun, Moon and angles have their own report lines in a natal reading.
const POINT_THEMES = {
  ...PLANET_THEMES,
  Sun: 'your sense of self',
  Moon: 'your emotional needs',
  Ascendant: 'how you meet the world',
  Midheaven: 'your public direction',
};

// The same points without "you", for readings about two named people.
const POINT_TOPICS = {
  Sun: 'sense of self',
  Moon: 'emotional needs',
  Mercury: 'way of thinking and talking',
  Venus: 'values and way of drawing close',
  Mars: 'way of acting and defending',
  Jupiter: 'search for growth and meaning',
  Saturn: 'sense of structure and patience',
  Uranus: 'need for room',
  Neptune: 'imagination and ideals',
  Pluto: 'relationship to change and control',
  Chiron: 'old sore spot',
  'North Node': 'direction of stretch',
  Ascendant: 'way of meeting the world',
  Midheaven: 'public direction',
};

module.exports = { ASPECT_NOTES, PLANET_THEMES, POINT_THEMES, POINT_TOPICS };
