import type { ReportBlock, ReportDoc } from '@/lib/types';

function Block({ block }: { block: ReportBlock }) {
  if (block.type === 'numbered') {
    return <ol start={block.start}>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ol>;
  }
  if (block.type === 'bullets') return <ul>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
  return <p className={block.spaced ? 'is-spaced' : undefined}>{block.text}</p>;
}

/** A report laid out by its sections; one stored as text only is shown as written. */
export default function ReportText({ doc, text }: { doc?: ReportDoc | null; text: string }) {
  if (!doc) return <p className="report-doc pre-line">{text}</p>;
  return (
    <div className="report-doc">
      {doc.sections.map((section, i) => (
        <section key={i}>
          {section.heading && <h4>{section.heading}</h4>}
          {section.blocks.map((block, j) => <Block key={j} block={block} />)}
        </section>
      ))}
    </div>
  );
}
