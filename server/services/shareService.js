'use strict';
// What a share link may reveal about a reading's stored result.

const withoutBirthMoment = ({ utcDate: _instant, time: _zone, ...rest }) => rest;

/**
 * Birth charts leave the owner's account without any birth instant or time
 * zone. A transit keeps its calendar date.
 */
function shareableResult(type, result) {
  if (type === 'astrology_natal') return withoutBirthMoment(result);
  if (type === 'astrology_transit') {
    return {
      ...result,
      natal: withoutBirthMoment(result.natal),
      transit: withoutBirthMoment(result.transit),
    };
  }
  if (type === 'astrology_yearly') return { ...result, natal: withoutBirthMoment(result.natal) };
  if (type === 'astrology_synastry' || type === 'astrology_relationship') {
    const person = ({ name, chart }) => ({ name, chart: withoutBirthMoment(chart) });
    // The dated year belongs to the paid report, not to a share link.
    const { timing: _timing, ...pair } = result;
    return { ...pair, first: person(result.first), second: person(result.second) };
  }
  return result;
}

module.exports = { shareableResult };
