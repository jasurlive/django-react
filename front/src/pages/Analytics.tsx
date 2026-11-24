import { useGetDashboard } from "../hooks/GET/useGetDashboard";
import { useGetFeedbackStats } from "../hooks/GET/useGetFeedbackStats";
import { useGetReports, type ReportCategory } from "../hooks/GET/useGetReports";
import { formatAmount } from "../lib/format";
import { ErrorState, Skeleton } from "../shared/States";

// case: STATS + CHART. tiles from aggregate endpoints, a plain CSS bar chart computed from a list
// data: GET /api/dashboard/, /api/feedback/stats/, /api/reports/?page_size=100
const CATEGORIES: ReportCategory[] = ["sales", "costs", "other"];

export default function Analytics() {
  const dashboard = useGetDashboard();
  const feedback = useGetFeedbackStats();
  // 100 is the backend's max_page_size; for bigger tables add a grouped endpoint instead
  const reports = useGetReports({ pageSize: 100 });

  const error = dashboard.error ?? feedback.error ?? reports.error;
  const retry = () => {
    dashboard.retry();
    feedback.retry();
    reports.retry();
  };

  const d = dashboard.data;
  const f = feedback.data;
  const stats = [
    { label: "Users", value: d?.users, loading: dashboard.loading },
    { label: "Posts", value: d && (d.posts.draft ?? 0) + (d.posts.published ?? 0), loading: dashboard.loading },
    { label: "Reports total", value: d && formatAmount(d.reports_total), loading: dashboard.loading },
    { label: "Avg rating", value: f && (f.count ? `${f.average} / 5` : "–"), loading: feedback.loading },
  ];

  // report amount per category
  const totals = new Map<ReportCategory, number>(CATEGORIES.map((c) => [c, 0]));
  reports.data?.results.forEach((r) => totals.set(r.category, (totals.get(r.category) ?? 0) + Number(r.amount)));
  const bars = [...totals].map(([category, amount]) => ({ category, amount }));
  const max = Math.max(1, ...bars.map((b) => b.amount));

  return (
    <div className="page-container">
      <h1 className="page-title page-head">Analytics</h1>

      {error && <ErrorState message={error} onRetry={retry} />}

      {!error && (
        <>
          <div className="ui-stats">
            {stats.map((s) => (
              <div key={s.label} className="ui-card">
                <p className="ui-muted">{s.label}</p>
                {s.loading ? <Skeleton rows={1} height="1.75rem" /> : <p className="ui-stat-value">{s.value ?? "–"}</p>}
              </div>
            ))}
          </div>

          <h2 className="page-subtitle">Report amount by category</h2>
          <div className="ui-card">
            {reports.loading ? (
              <Skeleton rows={3} />
            ) : (
              <ul className="ui-bars">
                {bars.map((b) => (
                  <li key={b.category} className="ui-bar-row">
                    <span className="ui-muted">{b.category}</span>
                    <span className="ui-bar-track">
                      <span className="ui-bar-fill" style={{ width: `${(b.amount / max) * 100}%` }} />
                    </span>
                    <span className="ui-bar-value">{formatAmount(b.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
