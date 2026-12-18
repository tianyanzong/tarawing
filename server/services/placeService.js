'use strict';
// The bundled city list, read once and kept in memory. Searches are never stored.
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const zlib = require('node:zlib');
const { indexPlaces, searchPlaces } = require('../domain/places');

const FILE = path.join(__dirname, '..', 'assets', 'places.tsv.gz');
let loading = null;

/** Reads without blocking requests; a failed read is tried again next time. */
function loadPlaces() {
  if (!loading) {
    loading = fs.readFile(FILE)
      .then((bytes) => promisify(zlib.gunzip)(bytes))
      .then((text) => indexPlaces(text.toString('utf8')))
      .catch((error) => { loading = null; throw error; });
  }
  return loading;
}

async function findPlaces(query) {
  return searchPlaces(await loadPlaces(), query);
}

module.exports = { findPlaces, loadPlaces };
