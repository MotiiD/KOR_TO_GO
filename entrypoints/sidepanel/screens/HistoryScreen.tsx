import { formatCost, formatDate, scoreTone } from "../../../src/format";
import { HistoryStatusSchema, type JobPosting } from "../../../src/model";
import { getHistory, setHistoryStatus, watchHistory } from "../../../src/storage";
import { StateBadge } from "../components/StateBadge";
import { useStored } from "../hooks/useStored";

interface HistoryScreenProps {
  onOpen: (job: JobPosting) => void;
}

export function HistoryScreen({ onOpen }: HistoryScreenProps) {
  const { value: history, error } = useStored(getHistory, watchHistory);

  if (error) return <p className="error">{error}</p>;
  if (!history) return <p className="muted">Loading</p>;
  if (history.length === 0) return <p className="empty muted">No jobs yet.</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>Company</th>
          <th>Job title</th>
          <th>Date</th>
          <th>Score</th>
          <th>Resume</th>
          <th>Cost</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {history.map((record) => (
          <tr
            key={record.url}
            className="clickable"
            onClick={() => {
              onOpen(record.job);
            }}
          >
            <td>{record.job.company}</td>
            <td>
              <button className="link">{record.job.title}</button>
            </td>
            <td>{formatDate(record.date)}</td>
            <td>
              <StateBadge label={`${record.score}/100`} tone={scoreTone(record.score)} />
            </td>
            <td>{record.baseResume.label}</td>
            <td className="mono">{formatCost(record.costUsd)}</td>
            <td>
              <select
                aria-label={`Status of ${record.job.title} at ${record.job.company}`}
                value={record.status}
                onClick={(e) => {
                  e.stopPropagation();
                }}
                onChange={(e) => {
                  void setHistoryStatus(record.url, HistoryStatusSchema.parse(e.target.value));
                }}
              >
                {HistoryStatusSchema.options.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
