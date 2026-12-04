import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { FiPlus } from "react-icons/fi";
import "../css/home.css";
import { useDashboard } from "../hooks/GET/usePages";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { formatDate } from "../lib/format";
import PageIcon from "../shared/PageIcon";
import Modal from "../shared/Modal";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";
import PageForm from "./page/PageForm";

// overview from /api/dashboard/: totals, one tile per top-level page (with its whole branch counted
// by the server), recently changed records
export default function Home() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const { data, loading, error, retry } = useDashboard();
  const [creating, setCreating] = useState(false);

  return (
    <div className="page-container home">
      <div className="page-head">
        <h1 className="page-title home-title ui-grow">{import.meta.env.VITE_APP_TITLE || t("menu.home")}</h1>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <FiPlus /> {t("page.new")}
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={retry} />}
      {loading && !data && <Skeleton rows={4} height="2.5rem" />}

      {data && (
        <>
          <p className="home-stats ui-muted">
            <span><b>{data.pages}</b> {t("home.pages")}</span>
            <span><b>{data.records}</b> {t("home.records")}</span>
            <Link to="/users"><b>{data.users}</b> {t("home.users")}</Link>
          </p>

          {data.roots.length === 0 && (
            <EmptyState title={t("common.empty")} text={t("home.start")}>
              <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                <FiPlus /> {t("page.new")}
              </button>
            </EmptyState>
          )}

          <div className="home-tiles">
            {data.roots.map((root) => (
              <Link key={root.slug} to={`/p/${root.slug}`} className="home-tile">
                <span className="home-tile-icon"><PageIcon name={root.icon} /></span>
                <span className="home-tile-value">{root.records}</span>
                <span className="home-tile-label">
                  {root.title}
                  {root.pages > 0 && <span className="ui-muted"> · {root.pages} {t("home.pages").toLowerCase()}</span>}
                </span>
              </Link>
            ))}
          </div>

          {data.recent.length > 0 && (
            <section>
              <h2 className="home-list-title">{t("home.recent")}</h2>
              <ul className="home-list">
                {data.recent.map((r) => (
                  <li key={r.id}>
                    <Link to={`/p/${r.page.slug}`}>
                      <span className="home-item-title">{r.title}</span>
                      <span className="ui-badge">{r.page.title}</span>
                      <span className="ui-muted home-item-date">{formatDate(r.updated)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title={t("page.new")}>
        {creating && (
          <PageForm
            onCancel={() => setCreating(false)}
            onSaved={(slug) => {
              setCreating(false);
              navigate(`/p/${slug}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
