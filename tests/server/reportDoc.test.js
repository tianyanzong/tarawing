'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const { heading, readReport } = serverRequire('./domain/reportDoc');

test('marked headings, lists and paragraphs become sections and blocks', () => {
  const { doc, text } = readReport([
    'A lead line.', '', heading('NEXT 7 DAYS'), '1. Write it down.', '2. Say it.', '',
    heading('问题'), '- 第一', '- 第二', '一段话。',
  ].join('\n'));
  assert.deepEqual(doc, { version: 1, sections: [
    { heading: '', blocks: [{ type: 'paragraph', text: 'A lead line.' }] },
    { heading: 'NEXT 7 DAYS', blocks: [{ type: 'numbered', start: 1, items: ['Write it down.', 'Say it.'] }] },
    { heading: '问题', blocks: [{ type: 'bullets', items: ['第一', '第二'] }, { type: 'paragraph', text: '一段话。' }] },
  ] });
  assert.equal(text, 'A lead line.\n\nNEXT 7 DAYS\n1. Write it down.\n2. Say it.\n\n问题\n- 第一\n- 第二\n一段话。');
});

test('a list that goes on after a note keeps its numbers', () => {
  const { text } = readReport('1. One.\nA note.\n2. Two.');
  assert.equal(text, '1. One.\nA note.\n2. Two.');
});

test('a blank line inside a section is kept', () => {
  const { doc, text } = readReport(`${heading('A')}\n\nOne.\n\nTwo.`);
  assert.equal(doc.sections[0].blocks[1].spaced, true);
  assert.equal(text, 'A\nOne.\n\nTwo.');
});

test('text without markers is one untitled section, and no text is no document', () => {
  assert.equal(readReport('Just words.\r\n\r\nMore.').doc.sections[0].heading, '');
  assert.deepEqual(readReport('  \n '), { text: '', doc: null });
});
