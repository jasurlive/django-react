import { useDeferredValue, useState, type FormEvent } from "react";
import { FiEdit2, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import "../css/users.css";
import { useGetUsers, type User } from "../hooks/GET/useGetUsers";
import { useAction } from "../hooks/POST/useAction";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { api } from "../lib/api";
import Modal from "../shared/Modal";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";
import { confirmDialog } from "../lib/confirm";
import { useAuth, type Role } from "../lib/auth";
import { formatDate } from "../lib/format";

// users manager: the real login accounts (Django users). search for everyone; add, edit, delete for admins. data: /api/users/
export default function Users() {
  const { t } = useLocale();
  const { user: me, isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const { data: users, loading, error, retry } = useGetUsers(q);
  const action = useAction();
  // null = closed, "new" = create, a User = edit
  const [form, setForm] = useState<User | "new" | null>(null);

  async function remove(u: User) {
    if (!(await confirmDialog({ text: t("common.confirmDelete") }))) return;
    if (await action.run(() => api.delete(`/users/${u.id}/`).then(() => true))) retry();
  }

  return (
    <div className="page-container users">
      <div className="page-head">
        <h1 className="page-title">{t("users.title")}</h1>
        {users && <span className="ui-badge">{users.length}</span>}
      </div>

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
        {isAdmin && (
          <button type="button" className="btn btn-primary ui-toolbar-end" onClick={() => setForm("new")}>
            <FiPlus /> {t("users.new")}
          </button>
        )}
      </div>

      {action.error && <p className="ui-form-error">{action.error}</p>}
      {loading && !users && <Skeleton rows={5} height="3.25rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}
      {users?.length === 0 && <EmptyState title={t("users.empty")} />}

      {users && users.length > 0 && (
        <ul className="users-list">
          {users.map((u) => (
            <li key={u.id} className={`users-row ${u.is_active ? "" : "is-inactive"}`}>
              <span className="ui-avatar">{u.initials}</span>
              <div className="users-name">
                <strong>{u.full_name}</strong>
                <span className="ui-muted">@{u.username}</span>
              </div>
              <span className="users-seen ui-muted" title={t("users.lastLogin")}>
                {u.last_login ? formatDate(u.last_login) : t("users.never")}
              </span>
              <span className={`ui-badge ${u.is_active && u.role !== "member" ? "" : "is-muted"}`}>
                {t(u.is_active ? `users.${u.role}` : "users.inactive")}
              </span>
              {isAdmin && (
                <div className="users-actions">
                  <button type="button" className="ui-icon-btn" aria-label={t("common.edit")} onClick={() => setForm(u)}>
                    <FiEdit2 />
                  </button>
                  {u.id !== me?.id && (
                    <button type="button" className="ui-icon-btn is-danger" aria-label={t("common.delete")} onClick={() => remove(u)}>
                      <FiTrash2 />
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal open={form !== null} onClose={() => setForm(null)} title={t(form === "new" ? "users.new" : "users.edit")}>
        {form && (
          <UserForm
            user={form === "new" ? undefined : form}
            isSelf={form !== "new" && form.id === me?.id}
            onCancel={() => setForm(null)}
            onSaved={() => {
              setForm(null);
              retry();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

const ROLES: Role[] = ["member", "manager", "admin"];

function UserForm({ user, isSelf, onSaved, onCancel }: { user?: User; isSelf: boolean; onSaved: () => void; onCancel: () => void }) {
  const { t } = useLocale();
  const save = useAction();
  const [data, setData] = useState({
    username: user?.username ?? "",
    first_name: user?.first_name ?? "",
    last_name: user?.last_name ?? "",
    email: user?.email ?? "",
    role: user?.role ?? ("member" as Role),
    is_active: user?.is_active ?? true,
    password: "",
  });
  const set = (patch: Partial<typeof data>) => setData((d) => ({ ...d, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await save.run(() => (user ? api.put(`/users/${user.id}/`, data) : api.post("/users/", data)));
    if (ok) onSaved();
  }

  return (
    <form className="ui-form" onSubmit={submit}>
      <div className="ui-form-row">
        <label className="ui-field">
          <span>{t("users.firstName")}</span>
          <input className="ui-control" value={data.first_name} onChange={(e) => set({ first_name: e.target.value })} maxLength={150} autoFocus />
        </label>
        <label className="ui-field">
          <span>{t("users.lastName")}</span>
          <input className="ui-control" value={data.last_name} onChange={(e) => set({ last_name: e.target.value })} maxLength={150} />
        </label>
      </div>
      <div className="ui-form-row">
        <label className="ui-field">
          <span>{t("users.username")}</span>
          <input
            className="ui-control"
            value={data.username}
            onChange={(e) => set({ username: e.target.value })}
            required
            maxLength={150}
            autoCapitalize="none"
            autoComplete="off"
          />
        </label>
        <label className="ui-field">
          <span>{t("users.email")}</span>
          <input
            className="ui-control"
            type="email"
            value={data.email}
            onChange={(e) => set({ email: e.target.value })}
            autoCapitalize="none"
            autoComplete="off"
          />
        </label>
      </div>
      <label className="ui-field">
        <span>{t("users.password")}</span>
        <input
          className="ui-control"
          type="password"
          value={data.password}
          onChange={(e) => set({ password: e.target.value })}
          required={!user}
          placeholder={user ? t("users.passwordKeep") : ""}
          autoComplete="new-password"
        />
      </label>
      {/* can't lock yourself out: the server refuses it too */}
      <div className="ui-field">
        <span>{t("users.role")}</span>
        <div className="ui-segmented">
          {ROLES.map((r) => (
            <button key={r} type="button" aria-pressed={data.role === r} disabled={isSelf} onClick={() => set({ role: r })}>
              {t(`users.${r}`)}
            </button>
          ))}
        </div>
        <span className="ui-hint">{t(`users.${data.role}Hint`)}</span>
      </div>
      <div className="ui-form-row">
        <label className="ui-check">
          <input type="checkbox" checked={data.is_active} disabled={isSelf} onChange={(e) => set({ is_active: e.target.checked })} />
          {t("users.active")}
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
