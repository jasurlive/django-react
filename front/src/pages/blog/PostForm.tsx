import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { useAction } from "../../hooks/POST/useAction";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import type { Post, PostStatus } from "../../hooks/GET/useGetPosts";

// create (no `post`) or edit a post. POST /api/posts/ or PUT /api/posts/<id>/
export default function PostForm({ post, onSaved, onCancel }: {
  post?: Post;
  onSaved: (post: Post) => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const save = useAction();
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [tags, setTags] = useState(post?.tags.join(", ") ?? "");
  const [status, setStatus] = useState<PostStatus>(post?.status ?? "draft");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const data = { title, body, status, tags: tags.split(",").map((s) => s.trim()).filter(Boolean) };
    const saved = await save.run(() =>
      post ? api.put<Post>(`/posts/${post.id}/`, data) : api.post<Post>("/posts/", data),
    );
    if (saved) onSaved(saved);
  }

  return (
    <form className="ui-form" onSubmit={submit}>
      <label className="ui-field">
        <span>{t("blog.fieldTitle")}</span>
        <input className="ui-control" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
      </label>
      <label className="ui-field">
        <span>{t("blog.fieldBody")}</span>
        <textarea className="ui-control" rows={8} value={body} onChange={(e) => setBody(e.target.value)} required />
      </label>
      <div className="ui-form-row">
        <label className="ui-field">
          <span>{t("blog.fieldTags")}</span>
          <input className="ui-control" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="react, django" />
        </label>
        <label className="ui-field">
          <span>{t("blog.status")}</span>
          <select className="ui-control" value={status} onChange={(e) => setStatus(e.target.value as PostStatus)}>
            <option value="draft">{t("blog.draft")}</option>
            <option value="published">{t("blog.published")}</option>
          </select>
        </label>
      </div>
      {save.error && <p className="ui-form-error">{save.error}</p>}
      <div className="ui-form-actions">
        <button type="button" className="btn" onClick={onCancel}>{t("common.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={save.busy}>
          {save.busy ? t("common.saving") : t("common.save")}
        </button>
      </div>
    </form>
  );
}
