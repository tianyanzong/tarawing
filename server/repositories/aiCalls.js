'use strict';
// One row for each call to an AI provider, with the tokens it counted. Nothing in
// it tells which customer or reading the call was for.

const insert = (database, { id, at, providerId, model, outcome, inputTokens, outputTokens }) => database.run(
  `INSERT INTO ai_calls (id,at,provider_id,model,outcome,input_tokens,output_tokens)
   VALUES ($1,$2,$3,$4,$5,$6,$7)`,
  [id, at, providerId, model, outcome, inputTokens, outputTokens],
);
const COUNTS = `COUNT(*) FILTER (WHERE outcome='used')::int AS used,
  COUNT(*) FILTER (WHERE outcome='unusable')::int AS unusable,
  COUNT(*) FILTER (WHERE outcome='failed')::int AS failed,
  COALESCE(SUM(input_tokens),0)::float8 AS input_tokens, COALESCE(SUM(output_tokens),0)::float8 AS output_tokens`;
const byDaySince = (database, fromIso) => database.all(
  `SELECT LEFT(at,10) AS day, ${COUNTS} FROM ai_calls WHERE at>=$1 GROUP BY 1`, [fromIso],
);
const byModelSince = (database, fromIso) => database.all(
  `SELECT provider_id, model, ${COUNTS} FROM ai_calls WHERE at>=$1
   GROUP BY provider_id, model ORDER BY COUNT(*) DESC, provider_id, model`, [fromIso],
);
const deleteBefore = (database, beforeIso) => database.run('DELETE FROM ai_calls WHERE at<$1', [beforeIso]);

module.exports = { byDaySince, byModelSince, deleteBefore, insert };
