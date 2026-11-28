'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeNatalChart } = serverRequire('./services/astrologyService');

const RAD = Math.PI / 180;

/**
 * Where an ecliptic point sits in the local sky, derived here from spherical
 * astronomy so the check does not depend on the Ascendant formula under test.
 */
function horizontalPosition(eclipticLongitude, utcIso, latitude, longitude) {
  const jd = Date.parse(utcIso) / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const eps = (23.439291 - 0.0130042 * T) * RAD;
  const lst = (280.46061837 + 360.98564736629 * (jd - 2451545.0) + longitude) * RAD;
  const lambda = eclipticLongitude * RAD;
  const rightAscension = Math.atan2(Math.sin(lambda) * Math.cos(eps), Math.cos(lambda));
  const declination = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const hourAngle = lst - rightAscension;
  const lat = latitude * RAD;
  const altitude = Math.asin(
    Math.sin(lat) * Math.sin(declination)
      + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle),
  ) / RAD;
  // A negative hour angle means the point has not crossed the meridian yet.
  return { altitude, isEastern: Math.sin(hourAngle) < 0 };
}

test('Ascendant is the ecliptic point rising on the eastern horizon', () => {
  const places = [
    { latitude: -60, longitude: -70 },
    { latitude: -33.87, longitude: 151.21 },
    { latitude: 0, longitude: 0 },
    { latitude: 40.71, longitude: -74.01 },
    { latitude: 51.5, longitude: -0.12 },
    { latitude: 64, longitude: 25 },
  ];
  for (const place of places) {
    for (let minutes = 0; minutes < 1440; minutes += 97) {
      const birthTime = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      const chart = computeNatalChart({ birthDate: '1992-04-18', birthTime, ...place });
      const sky = horizontalPosition(
        chart.ascendant.longitude, chart.utcDate, place.latitude, place.longitude,
      );
      const where = `lat ${place.latitude}, ${birthTime} UTC`;
      assert.ok(Math.abs(sky.altitude) < 0.05, `${where}: altitude ${sky.altitude}`);
      assert.ok(sky.isEastern, `${where}: Ascendant is on the western horizon (the Descendant)`);
    }
  }
});

test('at sunrise the Ascendant is close to the Sun', () => {
  const chart = computeNatalChart({
    birthDate: '2000-03-20', birthTime: '06:05', latitude: 0, longitude: 0,
  });
  const separation = Math.abs(((chart.ascendant.longitude - chart.sun.longitude + 540) % 360) - 180);
  assert.ok(separation < 2, `separation ${separation}`);
});
