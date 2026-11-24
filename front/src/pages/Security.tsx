import { useGet } from "../hooks/GET/useGet";
import { useGetPosts } from "../hooks/GET/useGetPosts";
import { useGetReports } from "../hooks/GET/useGetReports";
import { formatDate } from "../lib/format";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";

// case: FEED + EMPTY + ERROR side by side
//  - activity log: newest posts and reports merged into one timeline
//  - alerts: a section with nothing in it
//  - sessions: /api/sessions/ doesn't exist yet, so it shows the error box + retry.
//    add a sessions app in back/apps/ and this starts working
export default function Security() {
  const posts = useGetPosts();
  const reports = useGetReports({ pageSize: 8 });
  const sessions = useGet<unknown[]>("/sessions/");

  const loading = posts.loading || reports.loading;
  const error = posts.error ?? reports.error;
  const events = [
    ...(posts.data ?? []).map((p) => ({ key: `post-${p.id}`, title: `Post "${p.title}"`, kind: p.status, at: p.created })),
    ...(reports.data?.results ?? []).map((r) => ({ key: `report-${r.id}`, title: `Report "${r.title}"`, kind: r.category, at: r.created })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  return (
    <div className="page-container">
      <h1 className="page-title page-head">Security</h1>

      <div className="ui-columns">
        <section>
          <h2 className="page-subtitle">Activity log</h2>
          {loading && <Skeleton rows={8} height="2.5rem" />}
          {error && (
            <ErrorState
              message={error}
              onRetry={() => {
                posts.retry();
                reports.retry();
              }}
            />
          )}
          {!loading && !error && events.length === 0 && <EmptyState title="No activity yet" />}
          {!loading && (
            <ol className="ui-feed">
              {events.map((e) => (
                <li key={e.key} className="ui-feed-item">
                  <p className="ui-feed-title">{e.title}</p>
                  <p className="ui-muted">
                    {e.kind} · {formatDate(e.at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section>
          <h2 className="page-subtitle">Alerts</h2>
          <EmptyState title="No active alerts" text="You'll see suspicious logins and failed attempts here." />

          <h2 className="page-subtitle">Active sessions</h2>
          {sessions.loading && <Skeleton rows={2} height="2.5rem" />}
          {sessions.error && <ErrorState message={sessions.error} onRetry={sessions.retry} />}
        </section>
      </div>
    </div>
  );
}
