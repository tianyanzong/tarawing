'use strict';
/**
 * Checks the body, or the query with `source` 'query'. The route reads what came out of
 * the check: `req.body`, or `req.validQuery` (Express does not let `req.query` be replaced).
 * Without a body there is no `req.body`; it is checked as an empty one.
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      return res.status(400).json({ error: 'Invalid request.', details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    req[source === 'query' ? 'validQuery' : source] = result.data;
    next();
  };
}
module.exports = { validate };
