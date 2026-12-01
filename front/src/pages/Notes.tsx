import { useState, type DragEvent, type FormEvent } from "react";
import { FiChevronLeft, FiChevronRight, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import "../css/notes.css";
import { NOTE_STATUSES, useGetNotes, type Note, type NoteStatus } from "../hooks/GET/useGetNotes";
import { useAction } from "../hooks/POST/useAction";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { api } from "../lib/api";
import type { MessageKey } from "../locales";
import Modal from "../shared/Modal";
import { ErrorState, Skeleton } from "../shared/States";

const LABEL: Record<NoteStatus, MessageKey> = { todo: "notes.todo", doing: "notes.doing", done: "notes.done" };

// board: To do / Doing / Done. drag cards between columns (mouse) or use the arrows (touch)
export default function Notes() {
  const { t } = useLocale();
  const { data: notes, loading, error, retry } = useGetNotes();
  const action = useAction();
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState<Note | null>(null);
  const [dragOver, setDragOver] = useState<NoteStatus | null>(null);
  // moves show instantly; the server copy replaces this after the refetch
  const [moved, setMoved] = useState<Record<number, NoteStatus>>({});

  const statusOf = (n: Note) => moved[n.id] ?? n.status;

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (await action.run(() => api.post("/notes/", { title: title.trim() }))) {
      setTitle("");
      retry();
    }
  }

  async function move(note: Note, status: NoteStatus) {
    if (statusOf(note) === status) return;
    setMoved((m) => ({ ...m, [note.id]: status }));
    await action.run(() => api.patch(`/notes/${note.id}/`, { status }));
    setMoved((m) => {
      const { [note.id]: _, ...rest } = m;
      return rest;
    });
    retry();
  }

  async function remove(note: Note) {
    if (!confirm(t("common.confirmDelete"))) return;
    if (await action.run(() => api.delete(`/notes/${note.id}/`).then(() => true))) retry();
  }

  function drop(e: DragEvent, status: NoteStatus) {
    e.preventDefault();
    setDragOver(null);
    const note = notes?.find((n) => n.id === Number(e.dataTransfer.getData("text/plain")));
    if (note) move(note, status);
  }

  return (
    <div className="page-container notes">
      <h1 className="page-title page-head">{t("notes.title")}</h1>

      <form className="notes-add" onSubmit={add}>
        <input
          className="ui-control"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("notes.placeholder")}
          aria-label={t("notes.placeholder")}
          maxLength={200}
        />
        <button type="submit" className="btn btn-primary" disabled={action.busy || !title.trim()}>
          <FiPlus /> {t("notes.add")}
        </button>
      </form>
      {action.error && <p className="ui-form-error">{action.error}</p>}

      {loading && !notes && <Skeleton rows={3} height="4rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}

      {notes && (
        <div className="notes-board">
          {NOTE_STATUSES.map((status, col) => {
            const list = notes.filter((n) => statusOf(n) === status);
            return (
              <section
                key={status}
                className={`notes-col notes-col-${status} ${dragOver === status ? "is-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(status);
                }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => drop(e, status)}
              >
                <h2 className="notes-col-title">
                  {t(LABEL[status])} <span className="notes-count">{list.length}</span>
                </h2>

                {list.length === 0 && <p className="notes-empty">{t("notes.empty")}</p>}

                {list.map((n) => (
                  <article
                    key={n.id}
                    className="notes-card"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", String(n.id))}
                  >
                    <p className="notes-card-title">{n.title}</p>
                    {n.body && <p className="notes-card-body">{n.body}</p>}
                    <div className="notes-card-actions">
                      <button
                        type="button"
                        className="ui-icon-btn"
                        aria-label={t("notes.moveLeft")}
                        disabled={col === 0}
                        onClick={() => move(n, NOTE_STATUSES[col - 1])}
                      >
                        <FiChevronLeft />
                      </button>
                      <button
                        type="button"
                        className="ui-icon-btn"
                        aria-label={t("notes.moveRight")}
                        disabled={col === NOTE_STATUSES.length - 1}
                        onClick={() => move(n, NOTE_STATUSES[col + 1])}
                      >
                        <FiChevronRight />
                      </button>
                      <span className="ui-grow" />
                      <button type="button" className="ui-icon-btn" aria-label={t("common.edit")} onClick={() => setEditing(n)}>
                        <FiEdit2 />
                      </button>
                      <button type="button" className="ui-icon-btn is-danger" aria-label={t("common.delete")} onClick={() => remove(n)}>
                        <FiTrash2 />
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={t("notes.edit")}>
        {editing && (
          <NoteForm
            note={editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              retry();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function NoteForm({ note, onSaved, onCancel }: { note: Note; onSaved: () => void; onCancel: () => void }) {
  const { t } = useLocale();
  const save = useAction();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [status, setStatus] = useState(note.status);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await save.run(() => api.patch(`/notes/${note.id}/`, { title, body, status }))) onSaved();
  }

  return (
    <form className="ui-form" onSubmit={submit}>
      <label className="ui-field">
        <span>{t("blog.fieldTitle")}</span>
        <input className="ui-control" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
      </label>
      <label className="ui-field">
        <span>{t("notes.details")}</span>
        <textarea className="ui-control" rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label className="ui-field">
        <span>{t("blog.status")}</span>
        <select className="ui-control" value={status} onChange={(e) => setStatus(e.target.value as NoteStatus)}>
          {NOTE_STATUSES.map((s) => (
            <option key={s} value={s}>{t(LABEL[s])}</option>
          ))}
        </select>
      </label>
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
