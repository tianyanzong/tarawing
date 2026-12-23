'use strict';
// How long an attempt to sign in to one account waits, by how many there were in the
// window from everywhere. It slows a guess spread over many addresses without
// refusing the owner, who at worst waits a few seconds.
const FREE_ATTEMPTS = 10;
const STEP_MS = 250;
const MAX_DELAY_MS = 3000;

const attemptDelayMs = (attempts) => Math.min(Math.max(0, attempts - FREE_ATTEMPTS) * STEP_MS, MAX_DELAY_MS);

module.exports = { attemptDelayMs };
