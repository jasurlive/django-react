import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { FiCheck, FiLogOut, FiMaximize, FiMinimize, FiUser } from "react-icons/fi";
import { useTheme } from "../hooks/LOCAL/useTheme";
import { useFullscreen } from "../hooks/LOCAL/useFullscreen";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { api, errorText, fieldErrors } from "../lib/api";
import { clearSession, setSession, useAuth, type User } from "../lib/auth";
import { isDarkTheme, type Theme } from "../lib/themes";
import { LOCALES, LOCALE_CODES, type MessageKey } from "../locales";
import { THEME_ICONS } from "../shared/ThemeIcons";
import "../css/settings.css";

// how to use the app: keep in sync with the shortcuts in components/Sidebar.tsx. texts live in locales/
const SHORTCUTS: { keys: string[]; action: MessageKey }[] = [
  { keys: ["Ctrl", "J"], action: "settings.shortcut.theme" },
  { keys: ["`"], action: "settings.shortcut.sidebar" },
  { keys: ["Space"], action: "settings.shortcut.sidebar" },
  { keys: ["Esc"], action: "settings.shortcut.fullscreen" },
];

const TIPS: MessageKey[] = [
  "settings.tip.theme",
  "settings.tip.mobile",
  "settings.tip.errors",
];

// section = title with a divider line, then its content
function Section({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={`settings-section ${className}`} aria-labelledby={id}>
      <h2 id={id} className="settings-section-title">{title}</h2>
      {children}
    </section>
  );
}

// a tile that renders in its own palette (data-theme scopes the CSS variables)
function ThemeTile({ t, label, active, onPick }: { t: Theme; label: string; active: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={active} aria-label={label} className="theme-tile" onClick={onPick}>
      <span className="theme-preview" data-theme={t} aria-hidden="true">
        <span className="theme-preview-side" />
        <span className="theme-preview-body">
          <span className="theme-preview-line is-strong" />
          <span className="theme-preview-line" />
          <span className="theme-preview-chip" />
        </span>
      </span>
      <span className="theme-tile-label">
        {THEME_ICONS[t]}
        {label}
        {active && <FiCheck className="theme-tile-check" />}
      </span>
    </button>
  );
}

// SIMPLE_PASSWORDS in back/.env decides the rules; the server checks them, the hint only explains
function ChangePassword() {
  const { t } = useLocale();
  const { user } = useAuth();
  const rules = user?.password_rules;
  const [oldPassword, setOld] = useState("");
  const [newPassword, setNew] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setDone(false);
    try {
      const res = await api.post<{ token: string; user: User }>("/auth/change-password/", {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setSession({ token: res.token, user: { ...res.user, password_rules: rules } }); // the old token stopped working
      setOld("");
      setNew("");
      setDone(true);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { new_password: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="settings-card ui-form" onSubmit={submit}>
      <div className="ui-form-row">
        <label className="ui-field">
          <span>{t("account.currentPassword")}</span>
          <input className="ui-control" type="password" autoComplete="current-password" required value={oldPassword} onChange={(e) => setOld(e.target.value)} />
          {errors.old_password && <small className="ui-field-error">{errors.old_password}</small>}
        </label>
        <label className="ui-field">
          <span>{t("account.newPassword")}</span>
          <input className="ui-control" type="password" autoComplete="new-password" required minLength={rules?.password_min_length ?? 1} value={newPassword} onChange={(e) => setNew(e.target.value)} />
          {rules && (
            <small className="ui-hint">
              {rules.simple_passwords ? t("account.simplePasswords") : t("account.strictPasswords", { n: rules.password_min_length })}
            </small>
          )}
          {(errors.new_password || errors.detail) && <small className="ui-field-error">{errors.new_password || errors.detail}</small>}
        </label>
      </div>
      {done && <p className="ui-hint" role="status">{t("account.passwordChanged")}</p>}
      <div className="ui-form-actions">
        <button className="btn btn-primary" disabled={busy || !oldPassword || !newPassword}>
          {busy ? t("common.saving") : t("account.changePassword")}
        </button>
      </div>
    </form>
  );
}

export default function Settings() {
  const { theme, setTheme, themes } = useTheme();
  const { fullscreen, toggleFullscreen, supported } = useFullscreen();
  const { locale, setLocale, t } = useLocale();
  const { user, role } = useAuth();
  const navigate = useNavigate();

  const groups = [
    { label: t("settings.light"), list: themes.filter((th) => !isDarkTheme(th)) },
    { label: t("settings.dark"), list: themes.filter(isDarkTheme) },
  ];

  return (
    <div className="page-container settings">
      {/* title left, language switch top right (once there are two languages) */}
      <header className="settings-head">
        <h1 className="page-title">{t("settings.title")}</h1>
        {LOCALE_CODES.length > 1 && <div role="radiogroup" aria-label={t("settings.language")} className="lang-list">
          {LOCALE_CODES.map((code) => {
            const { name, flag: Flag } = LOCALES[code];
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={code === locale}
                lang={code}
                aria-label={name}
                title={name}
                className="lang-option"
                onClick={() => setLocale(code)}
              >
                <Flag />
                <span>{code.toUpperCase()}</span>
              </button>
            );
          })}
        </div>}
      </header>

      <Section title={t("account.title")}>
        <div className="settings-card settings-account">
          <span className="settings-switch-icon"><FiUser /></span>
          <span className="ui-grow">
            <strong>{user?.username ?? "—"}</strong>
            <small className="ui-hint"> · {t(`users.${role}`)}</small>
          </span>
          <button type="button" className="btn btn-sm" onClick={() => { clearSession(); navigate("/login"); }}>
            <FiLogOut /> {t("account.logout")}
          </button>
        </div>
        <ChangePassword />
      </Section>

      <Section title={t("settings.theme")}>
        <div role="radiogroup" aria-label={t("settings.theme")} className="settings-card theme-groups">
          {groups.map((g) => (
            <div key={g.label}>
              <span className="settings-label">{g.label}</span>
              <div className="theme-grid">
                {g.list.map((th) => (
                  <ThemeTile
                    key={th}
                    t={th}
                    label={t(`theme.${th}`)}
                    active={th === theme}
                    onPick={() => setTheme(th)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("settings.display")}>
        {supported ? (
          <button
            type="button"
            role="switch"
            aria-checked={fullscreen}
            className="settings-card settings-switch"
            onClick={toggleFullscreen}
          >
            <span className="settings-switch-icon">{fullscreen ? <FiMinimize /> : <FiMaximize />}</span>
            <span className="settings-switch-text">
              {t("settings.fullscreen")}
              <small>{t("settings.fullscreenHint")}</small>
            </span>
            <span className="settings-knob" />
          </button>
        ) : (
          <p className="settings-card page-text">{t("settings.fullscreenUnsupported")}</p>
        )}
      </Section>

      <Section title={t("settings.shortcuts")} className="settings-shortcuts">
        <ul className="settings-card settings-rows">
          {SHORTCUTS.map((s) => (
            <li key={s.action}>
              <span>{t(s.action)}</span>
              <span className="shortcut-keys">
                {s.keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="settings-note">{t("settings.shortcutsHint")}</p>
      </Section>

      <Section title={t("settings.tips")}>
        <ol className="settings-card settings-rows tip-list">
          {TIPS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
      </Section>

      <footer className="settings-footer">
        © 2026 Jasur · <a href="https://jasurlive.uz">jasurlive.uz</a> · {t("settings.feedback")}:{" "}
        <a href="https://t.me/jasurlive_bot">@jasurlive_bot</a>
      </footer>
    </div>
  );
}
