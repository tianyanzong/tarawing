// One tarot card a day for a signed-in visitor, kept as an ordinary reading.
'use strict';
const { db, id, now } = require('../db');
const readingsRepo = require('../repositories/readings');
const { createShuffler } = require('../domain/shuffle');
const { drawProof } = require('../domain/shuffle/deal');
const { HttpError } = require('../utils/http');
const { onTopic } = require('./cardReport');
const { drawSingle } = require('./cardService');

/** Words the report side already reads as that topic. */
const QUESTIONS = {
  relationships: 'What should I notice about my relationship today?',
  career: 'What should I notice about my work today?',
  money: 'What should I notice about my money today?',
};

/** The visitor's own date may be a day ahead of or behind the server's. */
function refuseOtherDays(date) {
  const days = Math.abs(Date.parse(date) - Date.parse(now().slice(0, 10))) / 86400000;
  if (days > 1) throw new HttpError(400, 'A daily card can only be drawn for today.');
}

function dailyView(row) {
  const { dailyDate, topic = null } = row.input_data;
  const [{ card }] = onTopic(row.result_basic.cards, topic);
  return {
    id: row.id, date: dailyDate, topic,
    card: { name: card.name, reversed: !!card.reversed },
    message: card.meaning,
  };
}

async function getDailyCard(userId, date) {
  const row = await readingsRepo.findDaily(db, userId, date);
  return row ? dailyView(row) : null;
}

/** Draws today's card, or returns the one already drawn. */
async function drawDailyCard(userId, { date, topic }) {
  refuseOtherDays(date);
  const shuffler = createShuffler();
  await readingsRepo.insertDaily(db, {
    id: id('rd'), userId, type: 'tarot', question: QUESTIONS[topic] || null,
    inputData: { type: 'tarot', dailyDate: date, ...(topic ? { topic } : {}) },
    resultBasic: drawSingle('tarot', shuffler),
    drawProof: drawProof(shuffler),
    at: now(),
  });
  return getDailyCard(userId, date);
}

module.exports = { drawDailyCard, getDailyCard };
