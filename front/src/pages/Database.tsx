import { useState } from "react";
import { useGetPosts, type PostStatus } from "../hooks/GET/useGetPosts";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";

// case: FILTER + PAGINATION. tabs filter on the server (?status=), pages split the list here
// data: GET /api/posts/  or  /api/posts/?status=draft|published
const FILTERS = ["all", "draft", "published"] as const;
type Filter = (typeof FILTERS)[number];
const PAGE_SIZE = 10;

export default function Database() {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const { data: posts, loading, error, retry } = useGetPosts(filter === "all" ? undefined : (filter as PostStatus));

  const list = posts ?? [];
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const visible = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const pickFilter = (f: Filter) => {
    setFilter(f);
    setPage(1);
  };

  return (
    <div className="page-container">
      <h1 className="page-title page-head">Database</h1>

      <div className="ui-tabs" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === filter}
            className={`page-button ${f === filter ? "is-active" : ""}`}
            onClick={() => pickFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      {loading && <Skeleton rows={PAGE_SIZE} height="2.25rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}

      {!loading && posts && visible.length === 0 && (
        <EmptyState
          title={filter === "all" ? "No posts yet" : `No ${filter} posts`}
          text={filter === "all" ? "Load the demo: python manage.py loaddata blog_demo" : "Try another filter."}
        >
          {filter !== "all" && (
            <button type="button" className="page-button" onClick={() => pickFilter("all")}>
              Show all
            </button>
          )}
        </EmptyState>
      )}

      {!loading && visible.length > 0 && (
        <>
          <ul className="ui-list">
            {visible.map((p) => (
              <li key={p.id} className="ui-list-item">
                <span className={`ui-dot ${p.status === "published" ? "is-done" : ""}`} aria-hidden />
                <span className="ui-grow">{p.title}</span>
                {p.author_name && <span className="ui-muted">@{p.author_name}</span>}
                <span className="ui-badge">{p.status}</span>
              </li>
            ))}
          </ul>

          <div className="ui-pager">
            <button type="button" className="page-button" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span className="ui-muted">
              Page {page} of {pages}
            </span>
            <button type="button" className="page-button" disabled={page === pages} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}
