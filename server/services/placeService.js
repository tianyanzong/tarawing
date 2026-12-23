'use strict';
// The bundled city list, read once and kept in memory. Searches are never stored.
const fs = require('node:fs/promises');
const path = require('node:path');
const { setImmediate: nextTurn } = require('node:timers/promises');
const { promisify } = require('node:util');
const zlib = require('node:zlib');
const { createIndexer, searchPlaces } = require('../domain/places');
const { logger } = require('../utils/logger');

const FILE = path.join(__dirname, '..', 'assets', 'places.tsv.gz');
// How long the list is prepared before other requests get a turn.
const TURN_MS = 10;
let loading = null;

async function prepare(text) {
  const indexer = createIndexer();
  let turnEnds = performance.now() + TURN_MS;
  for (const line of text.split('\n')) {
    indexer.add(line);
    if (performance.now() > turnEnds) {
      await nextTurn();
      turnEnds = performance.now() + TURN_MS;
    }
  }
  return indexer.finish();
}

/** Reads without blocking requests; a failed read is tried again next time. */
function loadPlaces() {
  if (!loading) {
    loading = fs.readFile(FILE)
      .then((bytes) => promisify(zlib.gunzip)(bytes))
      .then((text) => prepare(text.toString('utf8')))
      .catch((error) => { loading = null; throw error; });
  }
  return loading;
}

async function findPlaces(query) {
  return searchPlaces(await loadPlaces(), query);
}

/** Started with the server, so the first person to search does not wait for the list. */
const warmPlaces = () => loadPlaces().catch((err) => logger.error('Could not read the list of places', { err }));

module.exports = { findPlaces, loadPlaces, warmPlaces };
