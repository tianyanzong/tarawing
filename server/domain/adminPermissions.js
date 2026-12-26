'use strict';
// The parts of the admin area that an admin can be given.
const ADMIN_PERMS = ['users', 'orders', 'readings', 'consults', 'settings', 'content'];

/** The known permissions in the stored JSON list; anything unreadable gives none. */
function parsePerms(raw) {
  try {
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list.filter((item) => ADMIN_PERMS.includes(item)) : [];
  } catch { return []; }
}

module.exports = { parsePerms };
