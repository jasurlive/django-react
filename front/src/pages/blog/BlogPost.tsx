import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { FiArrowLeft, FiEdit2, FiSend, FiTrash2 } from "react-icons/fi";
import "../../css/blog.css";
import { useGetPost } from "../../hooks/GET/useGetPosts";
import { useAction } from "../../hooks/POST/useAction";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import Modal from "../../shared/Modal";
import { ErrorState, Skeleton } from "../../shared/States";
import PostForm from "./PostForm";

// one post: read, edit, publish, delete, and comment
export default function BlogPost() {
  const { id = "" } = useParams();
  const { t } = useLocale();
  const navigate = useNavigate();
  const { data: post, loading, error, retry } = useGetPost(id);
  const [editing, setEditing] = useState(false);
  const action = useAction();
  const comment = useAction();
  const [name, setName] = useState(() => localStorage.getItem("comment-name") ?? "");
  const [body, setBody] = useState("");

  async function publish() {
    if (await action.run(() => api.post(`/posts/${id}/publish/`))) retry();
  }

  async function remove() {
    if (!confirm(t("common.confirmDelete"))) return;
    const ok = await action.run(() => api.delete(`/posts/${id}/`).then(() => true));
    if (ok) navigate("/blog");
  }

  async function addComment(e: FormEvent) {
    e.preventDefault();
    localStorage.setItem("comment-name", name);
    if (await comment.run(() => api.post(`/posts/${id}/comments/`, { name, body }))) {
      setBody("");
      retry();
    }
  }

  return (
    <div className="page-container blog blog-post">
      <Link to="/blog" className="blog-back">
        <FiArrowLeft /> {t("blog.back")}
      </Link>

      {loading && !post && <Skeleton rows={6} />}
      {error && <ErrorState message={error} onRetry={retry} />}

      {post && (
        <>
          <article>
            <h1 className="blog-post-title">{post.title}</h1>
            <div className="blog-meta">
              <span className={`ui-badge ${post.status === "draft" ? "is-muted" : ""}`}>
                {t(post.status === "published" ? "blog.published" : "blog.draft")}
              </span>
              <span>{formatDate(post.created)}</span>
              {post.tags.map((tag) => (
                <span key={tag} className="blog-tag">#{tag}</span>
              ))}
            </div>

            <div className="blog-actions">
              <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
                <FiEdit2 /> {t("common.edit")}
              </button>
              {post.status === "draft" && (
                <button type="button" className="btn btn-sm" onClick={publish} disabled={action.busy}>
                  <FiSend /> {t("blog.publish")}
                </button>
              )}
              <button type="button" className="btn btn-sm btn-danger" onClick={remove} disabled={action.busy}>
                <FiTrash2 /> {t("common.delete")}
              </button>
            </div>
            {action.error && <p className="ui-form-error">{action.error}</p>}

            <div className="blog-body">{post.body}</div>
          </article>

          <section className="blog-comments-section">
            <h2 className="blog-section-title">
              {t("blog.comments")} <span className="ui-muted">{post.comments.length}</span>
            </h2>

            {post.comments.length === 0 && <p className="ui-muted">{t("blog.noComments")}</p>}
            <ul className="blog-comment-list">
              {post.comments.map((c) => (
                <li key={c.id}>
                  <span className="ui-avatar">{c.name[0]?.toUpperCase()}</span>
                  <div>
                    <p className="blog-comment-head">
                      <strong>{c.name}</strong> <span className="ui-muted">{formatDate(c.created)}</span>
                    </p>
                    <p className="blog-comment-body">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>

            <form className="ui-form blog-comment-form" onSubmit={addComment}>
              <input
                className="ui-control"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("blog.commentName")}
                aria-label={t("blog.commentName")}
                required
                maxLength={50}
              />
              <textarea
                className="ui-control"
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t("blog.commentBody")}
                aria-label={t("blog.commentBody")}
                required
              />
              {comment.error && <p className="ui-form-error">{comment.error}</p>}
              <div className="ui-form-actions">
                <button type="submit" className="btn btn-primary" disabled={comment.busy}>
                  {t("blog.addComment")}
                </button>
              </div>
            </form>
          </section>

          <Modal open={editing} onClose={() => setEditing(false)} title={t("blog.edit")}>
            <PostForm
              post={post}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                retry();
              }}
            />
          </Modal>
        </>
      )}
    </div>
  );
}
