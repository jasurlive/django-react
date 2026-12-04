import { useState, type DragEvent } from "react";
import { FiFile, FiFilm, FiMusic, FiUploadCloud, FiX } from "react-icons/fi";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { api, errorText } from "../../lib/api";
import { fileUrl, isImage } from "../../lib/files";
import { formatSize } from "../../lib/format";
import type { FieldDef, FileValue } from "../../lib/types";

// attach files to a file field: pick or drop, each one is uploaded at once (POST /fields/<id>/upload/,
// checked there against the field's formats and size); the record keeps the list when it is saved
export default function FileInput({ field, value, onChange, id }: {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const { t } = useLocale();
  const files = Array.isArray(value) ? (value as FileValue[]).filter((f) => f && typeof f === "object") : [];
  const limits = field.upload ?? { accept: null, max_mb: 10, max_files: 20 };
  const room = limits.max_files - files.length;
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function add(list: FileList | null) {
    if (!list?.length || !field.id) return;
    setError(null);
    const picked = [...list].slice(0, Math.max(room, 0));
    if (list.length > picked.length) setError(t("file.tooMany", { n: limits.max_files }));
    const added: FileValue[] = [];
    setBusy(picked.length);
    for (const file of picked) {
      const body = new FormData();
      body.append("file", file);
      try {
        added.push(await api.post<FileValue>(`/fields/${field.id}/upload/`, body));
      } catch (err) {
        setError(`${file.name}: ${errorText(err).replace(/^file: /, "")}`);
      }
      setBusy((n) => n - 1);
    }
    if (added.length) onChange([...files, ...added]);
  }

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    add(e.dataTransfer.files);
  };

  const formats = limits.accept ? limits.accept.join(", ") : t("file.anyFormat");

  return (
    <div
      className={`file-input ${over ? "is-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f) => (
            <li key={f.id} className="file-item">
              <a href={fileUrl(f)} target="_blank" rel="noreferrer" className="file-thumb" title={f.name}>
                {isImage(f) ? <img src={fileUrl(f)} alt="" loading="lazy" /> : <FileIcon type={f.type} />}
              </a>
              <span className="file-meta">
                <span className="file-name">{f.name}</span>
                <span className="ui-hint">{formatSize(f.size)}</span>
              </span>
              <button
                type="button"
                className="ui-icon-btn"
                aria-label={`${t("file.remove")} ${f.name}`}
                title={t("file.remove")}
                onClick={() => onChange(files.filter((x) => x.id !== f.id))}
              >
                <FiX />
              </button>
            </li>
          ))}
        </ul>
      )}

      {room > 0 && (
        <label className="file-drop">
          <input
            id={id}
            type="file"
            className="file-native"
            multiple={room > 1}
            accept={limits.accept ? limits.accept.map((e) => `.${e}`).join(",") : undefined}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
            disabled={busy > 0}
          />
          <FiUploadCloud aria-hidden />
          <span>{busy > 0 ? t("file.uploading", { n: busy }) : t("file.add")}</span>
          <span className="ui-hint file-rules" title={formats}>{formats} · ≤ {limits.max_mb} MB</span>
        </label>
      )}

      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

function FileIcon({ type }: { type: string }) {
  if (type.startsWith("video/")) return <FiFilm />;
  if (type.startsWith("audio/")) return <FiMusic />;
  return <FiFile />;
}
