// A report as sections of paragraphs and lists. Writers, rule-based or AI, mark
// a heading line as "== Title ==", which needs no capital letters and so works
// in any language. Pages and PDFs lay out the document; `text` is its plain form.
'use strict';

const HEADING = /^==\s*(.+?)\s*==$/;
const NUMBERED = /^(\d{1,2})[.)]\s+(.*)$/;
const BULLET = /^[-•]\s+(.*)$/;

const heading = (title) => `== ${title} ==`;

/** `spaced` marks a block that follows a blank line. A list runs on across one. */
function addLine(blocks, line, gap) {
  const push = (block) => blocks.push(gap && blocks.length ? { ...block, spaced: true } : block);
  const last = blocks[blocks.length - 1];
  const numbered = NUMBERED.exec(line);
  if (numbered) {
    const number = Number(numbered[1]);
    if (last?.type === 'numbered' && last.start + last.items.length === number) last.items.push(numbered[2]);
    else push({ type: 'numbered', start: number, items: [numbered[2]] });
    return;
  }
  const bullet = BULLET.exec(line);
  if (bullet) {
    if (last?.type === 'bullets') last.items.push(bullet[1]);
    else push({ type: 'bullets', items: [bullet[1]] });
    return;
  }
  push({ type: 'paragraph', text: line });
}

function parseReport(source) {
  const sections = [];
  let section = null;
  let gap = false;
  for (const raw of String(source || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      gap = true;
      continue;
    }
    const title = HEADING.exec(line)?.[1];
    if (title || !section) {
      section = { heading: title || '', blocks: [] };
      sections.push(section);
    }
    if (!title) addLine(section.blocks, line, gap);
    gap = false;
  }
  return sections.length ? { version: 1, sections } : null;
}

function blockLines(block) {
  if (block.type === 'numbered') return block.items.map((item, index) => `${block.start + index}. ${item}`);
  if (block.type === 'bullets') return block.items.map((item) => `- ${item}`);
  return [block.text];
}

function renderReport(doc) {
  return (doc?.sections || []).map((section) => [
    ...(section.heading ? [section.heading] : []),
    ...section.blocks.flatMap((block) => [...(block.spaced ? [''] : []), ...blockLines(block)]),
  ].join('\n')).join('\n\n');
}

/** Marked text as both forms that are stored. */
function readReport(source) {
  const doc = parseReport(source);
  return { text: renderReport(doc), doc };
}

module.exports = { heading, parseReport, readReport, renderReport };
