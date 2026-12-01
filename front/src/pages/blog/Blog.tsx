import { useDeferredValue, useState } from "react";
import { Link, useNavigate } from "react-router";
import { FiMessageSquare, FiPlus, FiSearch } from "react-icons/fi";
import "../../css/blog.css";
import { useGetPosts, type PostStatus } from "../../hooks/GET/useGetPosts";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { formatDate } from "../../lib/format";
import Modal from "../../shared/Modal";
import { EmptyState, ErrorState, Skeleton } from "../../shared/States";
import PostForm from "./PostForm";

// list + search + status filter; "New post" opens the editor, saving jumps to the post
export default function Blog() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [status, setStatus] = useState<PostStatus | undefined>();
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const { data: posts, loading, error, retry } = useGetPosts({ status, q });
  const [creating, setCreating] = useState(false);

  const filters: { value?: PostStatus; label: string }[] = [
    { label: t("common.all") },
    { value: "published", label: t("blog.published") },
    { value: "draft", label: t("blog.draft") },
  ];

  return (
    <div className="page-container blog">
      <h1 className="page-title page-head">{t("blog.title")}</h1>

      <div className="ui-toolbar">
        <label className="ui-search ui-search-box">
          <FiSearch aria-hidden />
          <input
            className="ui-control"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("common.search")}
            aria-label={t("common.search")}
          />
        </label>
        <div className="ui-segmented" role="group">
          {filters.map((f) => (
            <button key={f.label} type="button" aria-pressed={status === f.value} onClick={() => setStatus(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary ui-toolbar-end" onClick={() => setCreating(true)}>
          <FiPlus /> {t("blog.new")}
        </button>
      </div>

      {loading && !posts && <Skeleton rows={4} height="5rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}
      {posts?.length === 0 && <EmptyState title={t("blog.empty")} />}

      <div className="blog-list">
        {posts?.map((p) => (
          <Link key={p.id} to={`/blog/${p.id}`} className="blog-card">
            <div className="blog-card-head">
              <h2 className="blog-card-title">{p.title}</h2>
              <span className={`ui-badge ${p.status === "draft" ? "is-muted" : ""}`}>
                {t(p.status === "published" ? "blog.published" : "blog.draft")}
              </span>
            </div>
            <p className="blog-card-text">{p.body}</p>
            <div className="blog-meta">
              <span>{formatDate(p.created)}</span>
              {p.tags.map((tag) => (
                <span key={tag} className="blog-tag">#{tag}</span>
              ))}
              <span className="blog-comments">
                <FiMessageSquare aria-hidden /> {p.comment_count}
              </span>
            </div>
          </Link>
        ))}
      </div>

      <Modal open={creating} onClose={() => setCreating(false)} title={t("blog.new")}>
        <PostForm onCancel={() => setCreating(false)} onSaved={(p) => navigate(`/blog/${p.id}`)} />
      </Modal>
    </div>
  );
}
