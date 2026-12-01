import { useRef, useState, type DragEvent } from "react";
import { FiDownload, FiFile, FiTrash2, FiUploadCloud } from "react-icons/fi";
import "../css/gallery.css";
import { useGetUploads, type Upload } from "../hooks/GET/useGetUploads";
import { useAction } from "../hooks/POST/useAction";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { api } from "../lib/api";
import { formatSize } from "../lib/format";
import Modal from "../shared/Modal";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";

const MAX = 10 * 1024 * 1024; // same limit as the backend (apps/gallery/serializers.py)

// upload (tap or drag & drop, several at once), grid of thumbnails, preview, delete
export default function Gallery() {
  const { t } = useLocale();
  const { data: files, loading, error, retry } = useGetUploads();
  const upload = useAction();
  const action = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [open, setOpen] = useState<Upload | null>(null);

  async function send(list: FileList | null) {
    if (!list?.length) return;
    const all = Array.from(list);
    const tooBig = all.filter((f) => f.size > MAX);
    const ok = all.filter((f) => f.size <= MAX);
    setProgress({ done: 0, total: ok.length });
    await upload.run(async () => {
      // one request per file; the ones that fit go up, the too-big ones are reported after
      for (const [i, file] of ok.entries()) {
        const form = new FormData();
        form.append("file", file);
        await api.post("/uploads/", form);
        setProgress({ done: i + 1, total: ok.length });
      }
      if (tooBig.length) throw new Error(`${t("gallery.tooBig")}: ${tooBig.map((f) => f.name).join(", ")}`);
    });
    setProgress(null);
    if (input.current) input.current.value = "";
    retry();
  }

  async function remove(file: Upload) {
    if (!confirm(t("common.confirmDelete"))) return;
    if (await action.run(() => api.delete(`/uploads/${file.id}/`).then(() => true))) {
      setOpen(null);
      retry();
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    send(e.dataTransfer.files);
  }

  return (
    <div className="page-container gallery">
      <div className="page-head">
        <h1 className="page-title">{t("gallery.title")}</h1>
        {files && <span className="ui-badge">{files.length}</span>}
      </div>

      <label
        className={`gallery-drop ${dragging ? "is-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input ref={input} type="file" multiple hidden onChange={(e) => send(e.target.files)} />
        <FiUploadCloud className="gallery-drop-icon" aria-hidden />
        <span className="gallery-drop-text">
          {progress ? `${t("gallery.uploading")} ${progress.done}/${progress.total}` : t("gallery.drop")}
        </span>
        <span className="ui-hint">{t("gallery.limit")}</span>
      </label>
      {(upload.error || action.error) && <p className="ui-form-error">{upload.error || action.error}</p>}

      {loading && !files && <Skeleton rows={2} height="8rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}
      {files?.length === 0 && <EmptyState title={t("gallery.empty")} />}

      <div className="gallery-grid">
        {files?.map((f) => (
          <button key={f.id} type="button" className="gallery-item" onClick={() => setOpen(f)} title={f.title}>
            {f.is_image ? (
              <img src={f.file} alt={f.title} loading="lazy" />
            ) : (
              <span className="gallery-file">
                <FiFile />
                <span>{f.title.split(".").pop()?.toUpperCase()}</span>
              </span>
            )}
            <span className="gallery-caption">
              <span className="gallery-name">{f.title}</span>
              <span className="gallery-size">{formatSize(f.size)}</span>
            </span>
          </button>
        ))}
      </div>

      <Modal open={open !== null} onClose={() => setOpen(null)} title={open?.title ?? ""}>
        {open && (
          <div className="gallery-preview">
            {open.is_image ? (
              <img src={open.file} alt={open.title} />
            ) : (
              <span className="gallery-file gallery-file-lg">
                <FiFile />
              </span>
            )}
            <p className="ui-muted">{formatSize(open.size)} · {open.content_type || "file"}</p>
            <div className="ui-form-actions">
              <button type="button" className="btn btn-danger" onClick={() => remove(open)} disabled={action.busy}>
                <FiTrash2 /> {t("common.delete")}
              </button>
              <a className="btn btn-primary" href={open.file} target="_blank" rel="noreferrer" download>
                <FiDownload /> {t("gallery.open")}
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
