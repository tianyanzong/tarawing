'use strict';

/**
 * Local birth date and clock time to a UTC instant. An omitted time means
 * noon; the offset is minutes east of UTC (+480 for UTC+8).
 */
function toUtcDate({ birthDate, birthTime, timezoneOffsetMinutes }) {
  const [year, month, day] = birthDate.split('-').map(Number);
  const [hour, minute] = (birthTime || '12:00').split(':').map(Number);
  const offset = Number.isFinite(timezoneOffsetMinutes) ? timezoneOffsetMinutes : 0;
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - offset * 60000);
}

module.exports = { toUtcDate };
