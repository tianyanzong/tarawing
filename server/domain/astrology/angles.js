'use strict';
const { norm360 } = require('./zodiac');

const RAD = Math.PI / 180;

/**
 * Ascendant and Midheaven from the sidereal time at the birthplace (`ramc`),
 * geographic latitude and obliquity, all in degrees.
 *
 * Inside the polar circles the ecliptic's rising point can fall behind the
 * Midheaven; the opposite horizon point is then used, so the Ascendant always
 * lies in the half of the zodiac that follows the Midheaven.
 */
function chartAngles({ ramc, latitude, obliquity }) {
  const theta = ramc * RAD;
  const eps = obliquity * RAD;
  const midheaven = norm360(Math.atan2(Math.sin(theta), Math.cos(theta) * Math.cos(eps)) / RAD);
  // Signs matter: negating both terms yields the Descendant, 180° away.
  const rising = norm360(Math.atan2(
    Math.cos(theta),
    -(Math.sin(theta) * Math.cos(eps) + Math.tan(latitude * RAD) * Math.sin(eps)),
  ) / RAD);
  const ascendant = norm360(rising - midheaven) > 180 ? norm360(rising + 180) : rising;
  return { ascendant, midheaven };
}

module.exports = { chartAngles };
