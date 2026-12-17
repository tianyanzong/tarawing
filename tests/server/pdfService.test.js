'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  getPdfReportContent,
  renderPdfTemplate,
  selectPdfTemplate,
} = serverRequire('./services/pdfService');

test('selects the Deep Insights report body and title', () => {
  const content = getPdfReportContent({
    type: 'tarot',
    detailed_report: 'Detailed body',
    deep_insights_report: 'Deep Insights body',
  }, 'tarot', 'deep_insights');

  assert.equal(content.title, 'Deep Insights Report — Tarot');
  assert.equal(content.body, 'Deep Insights body');
  assert.match(content.footer, /reflective guidance/);
});

test('keeps detailed report export unchanged by default', () => {
  const content = getPdfReportContent({
    type: 'tarot',
    detailed_report: 'Detailed body',
    deep_insights_report: 'Deep Insights body',
  }, 'tarot');

  assert.equal(content.title, 'Detailed Report — Tarot');
  assert.equal(content.body, 'Detailed body');
  assert.match(content.footer, /deterministic/);
});

test('selects the newest enabled PDF template for a report tier', () => {
  const selected = selectPdfTemplate([
    {
      kind: 'detail',
      status: 'enabled',
      content: 'older',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      kind: 'deep_insights',
      status: 'enabled',
      content: 'other tier',
      createdAt: '2026-03-01T00:00:00.000Z',
    },
    {
      kind: 'detail',
      status: 'disabled',
      content: 'disabled',
      createdAt: '2026-04-01T00:00:00.000Z',
    },
    {
      kind: 'detail',
      status: 'enabled',
      content: 'newer',
      createdAt: '2026-02-01T00:00:00.000Z',
    },
  ], 'detail');

  assert.equal(selected.content, 'newer');
  assert.equal(selectPdfTemplate([], 'detail'), null);
});

test('renders PDF template placeholders without changing report content', () => {
  const content = {
    title: 'Detailed Report — Tarot',
    body: 'The report body.',
    footer: 'Reflection only.',
  };
  const rendered = renderPdfTemplate({
    content: '{{title}}\n{{question}}\n{{report_body}}\n{{footer}}',
  }, content, {
    type: 'tarot',
    question: 'What next?',
    created_at: '2026-01-01T00:00:00.000Z',
  }, 'tarot');

  assert.match(rendered, /Detailed Report/);
  assert.match(rendered, /"What next\?"/);
  assert.match(rendered, /The report body\./);
  assert.match(rendered, /Reflection only\./);
});

const zlib = require('node:zlib');
const PDFDocument = serverRequire('pdfkit');
const { renderReportPdf, DEFAULT_PDF_TEMPLATE_CONTENT } = serverRequire('./services/pdfService');

const PAGE_EDGE = 24;
const reading = (fields) => ({
  type: 'tarot', created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', ...fields,
});

const bytes = (doc) => new Promise((resolve, reject) => {
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);
});

/** The text of every compressed stream in a PDF, which includes its character maps. */
function streams(pdf) {
  const found = [];
  for (let at = pdf.indexOf('stream\n'); at !== -1; at = pdf.indexOf('stream\n', at + 1)) {
    const end = pdf.indexOf('endstream', at);
    try { found.push(zlib.inflateSync(pdf.subarray(at + 7, end)).toString('latin1')); } catch { /* not compressed text */ }
  }
  return found.join('\n').toLowerCase();
}
const hex = (character) => character.codePointAt(0).toString(16).padStart(4, '0');

for (const [name, template] of [['plain', null], ['template', { content: DEFAULT_PDF_TEMPLATE_CONTENT }]]) {
  test(`${name}: a Chinese question and report keep their characters`, async () => {
    const pdf = await bytes(renderReportPdf(reading({
      question: '我今年应该换工作吗？', detailed_report: '建議：先小步嘗試。ひらがな',
    }), 'tarot', 'detail', template));

    assert.match(pdf.toString('latin1'), /NotoSansSC/);
    const maps = streams(pdf);
    // The character map lists what the embedded glyphs stand for.
    for (const character of '换工作吗？議嘗ひ') assert.ok(maps.includes(`<${hex(character)}>`), `${character} is missing`);
    assert.equal(maps.includes(`<${hex('龘')}>`), false);
  });

  test(`${name}: a Latin report keeps its fonts`, async () => {
    const pdf = await bytes(renderReportPdf(reading({
      question: 'Café — “what next?”', detailed_report: 'Sun at 23.64° …',
    }), 'tarot', 'detail', template));

    assert.doesNotMatch(pdf.toString('latin1'), /NotoSansSC/);
  });

  test(`${name}: the footer never takes a page of its own or overlaps the report`, async (t) => {
    const original = PDFDocument.prototype.text;
    let calls;
    t.mock.method(PDFDocument.prototype, 'text', function text(value, ...rest) {
      if (!this.watched) {
        this.watched = true;
        this.pagesAdded = 0;
        this.on('pageAdded', () => { this.pagesAdded += 1; });
      }
      const call = { text: String(value), pages: this.pagesAdded, from: typeof rest[1] === 'number' ? rest[1] : this.y, previousEnd: this.y };
      const result = original.call(this, value, ...rest);
      calls.push({ ...call, pagesAfter: this.pagesAdded, end: this.y, limit: this.page.height - PAGE_EDGE });
      return result;
    });

    let tightPages = 0;
    for (let lines = 1; lines <= 130; lines += 1) {
      calls = [];
      const doc = renderReportPdf(reading({
        detailed_report: Array.from({ length: lines }, (_, index) => `Line ${index + 1}`).join('\n'),
      }), 'tarot', 'detail', template);
      // Page numbers are stamped afterwards, below the footer.
      const footer = calls.filter((call) => !/^\d+ \/ \d+$/.test(call.text)).at(-1);
      assert.match(footer.text, /^This report is generated by/, `${lines} lines: the footer is written last, by itself`);
      assert.equal(footer.pagesAfter, footer.pages, `${lines} lines: the footer started a new page`);
      assert.ok(footer.from >= footer.previousEnd, `${lines} lines: the footer overlaps the report`);
      assert.ok(footer.end <= footer.limit + 0.01, `${lines} lines: the footer runs off the page`);
      if (footer.previousEnd > doc.page.height - 64 - 30) tightPages += 1;
      await bytes(doc);
    }
    assert.ok(tightPages > 0, 'some report must end close to the bottom margin');
  });
}
