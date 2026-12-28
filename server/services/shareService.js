'use strict';
// What a share link may reveal about a reading's stored result.

/** Longitudes cut to two decimals: finer ones would give the birth moment away more closely. */
function coarse(value) {
  if (Array.isArray(value)) return value.map(coarse);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [
    key, key === 'longitude' && Number.isFinite(inner) ? Math.floor(inner * 100 + 1e-7) / 100 : coarse(inner),
  ]));
}

/** Caveats about the zone of the birthplace say where somebody was born. */
const withoutZones = (result) => (
  Array.isArray(result.caveats) ? { ...result, caveats: result.caveats.filter((caveat) => !/time zone/i.test(caveat)) } : result
);

const withoutBirthMoment = ({ utcDate: _instant, time: _zone, ...rest }) => withoutZones(coarse(rest));

/**
 * Birth charts leave the owner's account without any birth instant or time
 * zone. A transit keeps its calendar date.
 */
function shareableResult(type, result) {
  if (type === 'astrology_natal') return withoutBirthMoment(result);
  if (type === 'astrology_transit') {
    return {
      ...withoutZones(result),
      natal: withoutBirthMoment(result.natal),
      transit: withoutBirthMoment(result.transit),
    };
  }
  if (type === 'astrology_yearly') return { ...withoutZones(result), natal: withoutBirthMoment(result.natal) };
  if (type === 'astrology_synastry' || type === 'astrology_relationship') {
    const person = ({ name, chart }) => ({ name, chart: withoutBirthMoment(chart) });
    // The dated year belongs to the paid report, not to a share link.
    const { timing: _timing, ...pair } = result;
    return { ...withoutZones(pair), first: person(result.first), second: person(result.second) };
  }
  return result;
}

module.exports = { shareableResult };
