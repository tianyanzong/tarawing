'use strict';
// One row for each call to an AI provider, with the tokens it counted. Nothing in
// it tells which customer or reading the call was for.

const insert = (database, { id, at, providerId, model, outcome, inputTokens, outputTokens }) => database.run(
  `INSERT INTO ai_calls (id,at,provider_id,model,outcome,input_tokens,output_tokens)
   VALUES ($1,$2,$3,$4,$5,$6,$7)`,
  [id, at, providerId, model, outcome, inputTokens, outputTokens],
);
const deleteBefore = (database, beforeIso) => database.run('DELETE FROM ai_calls WHERE at<$1', [beforeIso]);

module.exports = { deleteBefore, insert };
