// A report being edited: a title and a body per section. The server reads
// "== Title ==" lines back into sections.
import type { ReportBlock, ReportDoc } from '@/lib/types';

export interface EditedSection {
  title: string;
  body: string;
}

function blockLines(block: ReportBlock): string[] {
  if (block.type === 'numbered') return block.items.map((item, i) => `${block.start + i}. ${item}`);
  if (block.type === 'bullets') return block.items.map((item) => `- ${item}`);
  return [block.text];
}

export function toSections(doc: ReportDoc | null | undefined, text: string): EditedSection[] {
  if (!doc) return [{ title: '', body: text }];
  return doc.sections.map((section) => ({
    title: section.heading,
    body: section.blocks.flatMap((block) => [...(block.spaced ? [''] : []), ...blockLines(block)]).join('\n'),
  }));
}

export function toMarkedText(sections: EditedSection[]): string {
  return sections
    .map(({ title, body }) => [title.trim() ? `== ${title.trim()} ==` : '', body.trim()].filter(Boolean).join('\n'))
    .filter(Boolean)
    .join('\n\n');
}
