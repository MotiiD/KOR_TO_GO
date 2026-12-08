import { useState } from "react";
import { formatCost, formatDate, scoreTone } from "../../../src/format";
import {
  filterHistory,
  NO_FILTER,
  StatusFilterSchema,
  summarizeHistory,
} from "../../../src/historyView";
import { HistoryStatusSchema, type JobPosting } from "../../../src/model";
import { getHistory, setHistoryStatus, watchHistory } from "../../../src/storage";
import { StateBadge } from "../components/StateBadge";
import { useStored } from "../hooks/useStored";

interface HistoryScreenProps {
  onOpen: (job: JobPosting) => void;
}

export function HistoryScreen({ onOpen }: HistoryScreenProps) {
  const { value: history, error } = useStored(getHistory, watchHistory);
  const [filter, setFilter] = useState(NO_FILTER);

  if (error) return <p className="error">{error}</p>;
  if (!history) return <p className="muted">Loading</p>;
  if (history.length === 0) return <p className="empty muted">No jobs yet.</p>;

  const shown = filterHistory(history, filter);
  const summary = summarizeHistory(shown);

  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <span className="muted">Jobs</span>
          <strong className="mono">{summary.jobs}</strong>
        </div>
        <div className="stat">
          <span className="muted">Average score</span>
          <strong className="mono">
            {summary.averageScore === null ? "-" : `${summary.averageScore}/100`}
          </strong>
        </div>
        <div className="stat">
          <span className="muted">Total cost</span>
          <strong className="mono">{formatCost(summary.totalCostUsd)}</strong>
        </div>
      </div>
      {history.length > 1 && (
        <div className="row filters">
          <input
            type="search"
            aria-label="Search history"
            placeholder="Search company, title or resume"
            value={filter.query}
            onChange={(e) => {
              setFilter({ ...filter, query: e.target.value });
            }}
          />
          <select
            aria-label="Filter by status"
            value={filter.status}
            onChange={(e) => {
              setFilter({ ...filter, status: StatusFilterSchema.parse(e.target.value) });
            }}
          >
            <option value="all">All statuses</option>
            {HistoryStatusSchema.options.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      )}
      {shown.length === 0 ? (
        <p className="empty muted">No jobs match.</p>
      ) : (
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
            {shown.map((record) => (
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
      )}
    </div>
  );
}
