import { useState } from "react";
import { useGetReports } from "../hooks/GET/useGetReports";
import { formatAmount, formatDate } from "../lib/format";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";

// case: CARD GRID + SERVER PAGINATION. one card per record, the backend splits pages
// data: GET /api/reports/?page=N&page_size=12  ->  { count, next, previous, results }
const PAGE_SIZE = 12;

export default function Reports() {
  const [page, setPage] = useState(1);
  const { data, loading, error, retry } = useGetReports({ page, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / PAGE_SIZE));

  return (
    <div className="page-container">
      <div className="page-head">
        <h1 className="page-title">Reports</h1>
        {data && <span className="ui-badge">{data.count} total</span>}
      </div>

      {error && <ErrorState message={error} onRetry={retry} />}
      {!loading && data?.count === 0 && <EmptyState title="No reports yet" text="Add some in the Django admin." />}

      <div className="ui-grid">
        {loading &&
          Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="ui-card">
              <Skeleton rows={3} />
            </div>
          ))}

        {!loading &&
          data?.results.map((r) => (
            <article key={r.id} className="ui-card">
              <span className="ui-badge">{r.category}</span>
              <h2 className="ui-card-title">{r.title}</h2>
              <p className="ui-stat-value">{formatAmount(r.amount)}</p>
              {r.body && <p className="ui-card-text">{r.body}</p>}
              <p className="ui-muted">{formatDate(r.created)}</p>
            </article>
          ))}
      </div>

      {pages > 1 && (
        <div className="ui-pager">
          <button type="button" className="page-button" disabled={!data?.previous} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span className="ui-muted">
            Page {page} of {pages}
          </span>
          <button type="button" className="page-button" disabled={!data?.next} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
