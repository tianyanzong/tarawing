'use strict';
// One template of each kind is in use at a time, and one that is in use is never left without a successor.

function templateTimestamp(template) {
  return Date.parse(template?.updatedAt || template?.updated_at || template?.createdAt || template?.created_at || '') || 0;
}

function normalizeEnabledTemplates(templates) {
  if (!Array.isArray(templates)) return [];
  const winners = new Map();
  for (const template of templates) {
    if (template?.status !== 'enabled') continue;
    const current = winners.get(template.kind);
    if (!current || templateTimestamp(template) > templateTimestamp(current)) {
      winners.set(template.kind, template);
    }
  }
  return templates.map((template) => (
    template?.status === 'enabled' && winners.get(template.kind)?.id !== template.id
      ? { ...template, status: 'disabled' }
      : template
  ));
}

function assertCanDeleteEnabledTemplates(current, incoming, label) {
  if (!Array.isArray(current) || !Array.isArray(incoming)) return;
  const incomingById = new Map(incoming.map((template) => [template.id, template]));
  for (const template of current) {
    if (template?.status !== 'enabled') continue;
    const next = incomingById.get(template.id);
    const removedFromEvent = !next || next.kind !== template.kind;
    if (!removedFromEvent) continue;
    const replacement = incoming.some((candidate) => (
      candidate.id !== template.id
      && candidate.kind === template.kind
      && candidate.status === 'enabled'
    ));
    if (!replacement) {
      throw new Error(`Enable another ${label} template for this event before deleting "${template.name}".`);
    }
  }
}

module.exports = {
  assertCanDeleteEnabledTemplates,
  normalizeEnabledTemplates,
};
