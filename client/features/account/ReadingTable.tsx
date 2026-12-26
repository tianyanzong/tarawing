import Link from 'next/link';
import { readingStatusLabel, typeLabel } from '@/lib/labels';
import type { ReadingSummary } from '@/lib/types';
import type { useDeleteReading } from './useDeleteReading';
import type { ReportTier, useReportDownload } from './useReportDownload';

type Download = ReturnType<typeof useReportDownload>;
type Deletion = ReturnType<typeof useDeleteReading>;

const STATUS_CLASS: Record<string, string> = {
  detail_unpaid: 'tag--sky',
  detail_tobepaid: 'tag--gold',
  detail_paid: 'tag--gold',
  detail_unlocked: 'tag--gold',
};

const DOWNLOAD_LABEL: Record<ReportTier, string> = {
  detail: 'Download detail PDF',
  deep_insights: 'Download Deep Insights PDF',
};

function DownloadButton({ reading, tier, download }: { reading: ReadingSummary; tier: ReportTier; download: Download }) {
  const busy = download.isBusy(reading.id, tier);
  return (
    <button className="btn btn-ghost btn-compact" onClick={() => download.start(reading, tier)} disabled={busy}>
      {busy ? 'Downloading...' : DOWNLOAD_LABEL[tier]}
    </button>
  );
}

function ReadingRow({ reading, download, deletion }: { reading: ReadingSummary; download: Download; deletion: Deletion }) {
  return (
    <tr>
      <td>{typeLabel(reading.type)}</td>
      <td>
        {reading.question || '—'}
        {reading.foundInNote && <div className="form-note">Found in your note</div>}
        {reading.foundInReport && <div className="form-note">Found in your report</div>}
      </td>
      <td>
        <span className={`tag ${STATUS_CLASS[reading.status] || ''}`}>{readingStatusLabel(reading.status)}</span>
        {reading.detailedReportReady && <span className="tag tag--sky tag--after">detail ready</span>}
        {reading.deepInsightsReady && <span className="tag tag--gold tag--after">deep insights ready</span>}
      </td>
      <td>{new Date(reading.createdAt).toLocaleDateString()}</td>
      <td>
        <div className="table-actions">
          <Link href={`/readings/${reading.id}`} className="btn btn-ghost btn-compact">View</Link>
          {reading.detailedReportReady && <DownloadButton reading={reading} tier="detail" download={download} />}
          {reading.deepInsightsReady && <DownloadButton reading={reading} tier="deep_insights" download={download} />}
          <button
            className="btn btn-ghost btn-compact"
            onClick={() => deletion.remove(reading.id)}
            disabled={deletion.deleting === reading.id}
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function ReadingTable({ readings, searching, download, deletion }: {
  readings: ReadingSummary[] | null; searching: boolean; download: Download; deletion: Deletion;
}) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr><th>Type</th><th>Question</th><th>Status</th><th>Drawn</th><th></th></tr>
        </thead>
        <tbody>
          {readings?.map((reading) => (
            <ReadingRow key={reading.id} reading={reading} download={download} deletion={deletion} />
          ))}
          {readings && readings.length === 0 && (
            <tr><td colSpan={5} className="form-note">{searching ? 'No readings match this search.' : 'No readings yet — go draw one.'}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
