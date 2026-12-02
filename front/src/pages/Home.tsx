import { Link } from "react-router";
import { FiCheckSquare, FiEdit3, FiFileText, FiImage, FiUsers } from "react-icons/fi";
import "../css/home.css";
import { useGetDashboard } from "../hooks/GET/useGetDashboard";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { ErrorState, Skeleton } from "../shared/States";

// overview: counts from /api/dashboard/, each tile links to its page
export default function Home() {
  const { t } = useLocale();
  const { data, loading, error, retry } = useGetDashboard();

  // every number is computed by the backend (apps/dashboard/views.py), nothing is added up here
  const tiles = [
    { to: "/blog", icon: <FiEdit3 />, label: t("home.posts"), value: data?.posts.published },
    { to: "/notes", icon: <FiCheckSquare />, label: t("home.openNotes"), value: data?.open_notes_count },
    { to: "/users", icon: <FiUsers />, label: t("home.users"), value: data?.users },
    { to: "/gallery", icon: <FiImage />, label: t("home.uploads"), value: data?.uploads },
    { to: "/resume", icon: <FiFileText />, label: t("home.resumes"), value: data?.resumes },
  ];

  return (
    <div className="page-container home">
      <h1 className="page-title home-title">{import.meta.env.VITE_APP_TITLE || t("menu.home")}</h1>

      {error && <ErrorState message={error} onRetry={retry} />}

      <div className="home-tiles">
        {tiles.map((tile) => (
          <Link key={tile.to} to={tile.to} className="home-tile">
            <span className="home-tile-icon">{tile.icon}</span>
            <span className="home-tile-value">{tile.value ?? "–"}</span>
            <span className="home-tile-label">{tile.label}</span>
          </Link>
        ))}
      </div>

      {loading && !data && <Skeleton rows={4} height="2.5rem" />}

      {data && (
        <div className="home-lists">
          <section>
            <h2 className="home-list-title">{t("home.latestPosts")}</h2>
            <ul className="home-list">
              {data.latest_posts.length === 0 && <li className="home-empty">{t("common.empty")}</li>}
              {data.latest_posts.map((p) => (
                <li key={p.id}>
                  <Link to={`/blog/${p.id}`}>
                    <span className="home-item-title">{p.title}</span>
                    <span className="ui-badge">{t(p.status === "published" ? "blog.published" : "blog.draft")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="home-list-title">{t("home.openNotes")}</h2>
            <ul className="home-list">
              {data.open_notes.length === 0 && <li className="home-empty">{t("common.empty")}</li>}
              {data.open_notes.map((n) => (
                <li key={n.id}>
                  <Link to="/notes">
                    <span className="home-item-title">{n.title}</span>
                    <span className="ui-badge">{t(n.status === "doing" ? "notes.doing" : "notes.todo")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
