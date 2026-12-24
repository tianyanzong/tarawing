import type { TemplateStatus } from '@/lib/types';

interface EventTemplate { kind: string; status: TemplateStatus; updatedAt: string }

/** Whether any template is in use; with none, the built-in texts are. */
export const anyEnabled = (templates: EventTemplate[]) => templates.some((template) => template.status === 'enabled');

/**
 * Changes one template. Only one of a kind is enabled: enabling it turns the
 * others off, and giving an enabled one another kind turns it off.
 */
export function withTemplateChange<T extends EventTemplate>(templates: T[], index: number, patch: Partial<T>): T[] {
  const updatedAt = new Date().toISOString();
  const current = templates[index];
  const change: Partial<T> = patch.kind && current.status === 'enabled' ? { ...patch, status: 'disabled' } : patch;
  const kind = change.kind || current.kind;
  return templates.map((template, i) => {
    if (i === index) return { ...template, ...change, updatedAt };
    return change.status === 'enabled' && template.kind === kind && template.status === 'enabled'
      ? { ...template, status: 'disabled', updatedAt }
      : template;
  });
}
