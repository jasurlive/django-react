import { useState, type FormEvent } from "react";
import { FiLock, FiUser } from "react-icons/fi";
import "../css/login.css";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { ApiError, api, errorText } from "../lib/api";
import { setSession, type SessionUser } from "../lib/session";

// shown instead of the app while logged out. The account is the superuser from back/.env
// (SUPERUSER_USERNAME / SUPERUSER_PASSWORD, created by run-app.sh)
export default function Login() {
  const { t } = useLocale();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ token: string; user: SessionUser }>("/auth/login/", { username, password });
      setSession(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? t("login.wrong") : err instanceof ApiError && err.status === 429 ? t("login.slowDown") : errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="login-card ui-form" onSubmit={submit}>
        <div className="login-head">
          <img src="/arch.png" alt="" className="login-logo" />
          <h1 className="page-title">{import.meta.env.VITE_APP_TITLE || t("login.title")}</h1>
        </div>

        <label className="ui-field">
          <span>{t("login.username")}</span>
          <span className="login-input">
            <FiUser aria-hidden />
            <input
              className="ui-control"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              autoFocus
            />
          </span>
        </label>

        <label className="ui-field">
          <span>{t("login.password")}</span>
          <span className="login-input">
            <FiLock aria-hidden />
            <input
              className="ui-control"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </span>
        </label>

        {error && <p className="ui-form-error" role="alert">{error}</p>}

        <button type="submit" className="btn btn-primary login-submit" disabled={busy}>
          {busy ? t("login.busy") : t("login.submit")}
        </button>
      </form>
    </main>
  );
}
