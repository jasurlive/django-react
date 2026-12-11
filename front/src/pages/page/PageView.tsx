import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { FiArrowDown, FiArrowUp, FiChevronRight, FiCornerDownRight, FiPlus, FiSettings, FiTrash2 } from "react-icons/fi";
import "../../css/pages.css";
import { pagesChanged, usePage } from "../../hooks/GET/usePages";
import { useAction } from "../../hooks/POST/useAction";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { api } from "../../lib/api";
import PageIcon from "../../shared/PageIcon";
import Modal from "../../shared/Modal";
import { ErrorState, Skeleton } from "../../shared/States";
import NotFound from "../NotFound";
import FieldList from "./FieldList";
import PageForm from "./PageForm";
import RecordTable from "./RecordTable";
import { confirmDialog } from "../../lib/confirm";
import { useAuth } from "../../lib/auth";

// /p/<slug>: one user-made page. Breadcrumbs up the tree, its branches (sub-pages, add as many as you like),
// then two tabs: Records (the data) and Fields (what each record holds)
export default function PageView() {
  const { slug = "" } = useParams();
  const { t } = useLocale();
  const navigate = useNavigate();
  const { data: page, loading, error, status, retry } = usePage(slug);
  const action = useAction();
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "fields" ? "fields" : "records";
  const [form, setForm] = useState<"edit" | "sub" | null>(null);

  if (status === 404) return <NotFound />;

  async function move(step: number) {
    if (!page) return;
    if (await action.run(() => api.post(`/pages/${page.slug}/move/`, { index: page.index + step }))) pagesChanged();
  }

  async function remove() {
    if (!page) return;
    const text = t("page.deleteConfirm", { title: page.title, pages: page.branch.pages, records: page.branch.records });
    if (!(await confirmDialog({ title: t("page.delete"), text, confirmLabel: t("page.delete") }))) return;
    if (await action.run(() => api.delete(`/pages/${page.slug}/`).then(() => true))) {
      pagesChanged();
      navigate(page.breadcrumbs.length ? `/p/${page.breadcrumbs.at(-1)!.slug}` : "/");
    }
  }

  return (
    <div className="page-container pv">
      {loading && !page && <Skeleton rows={6} height="2.5rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}

      {page && (
        <>
          <nav className="pv-crumbs" aria-label="breadcrumbs">
            <Link to="/">{t("menu.home")}</Link>
            {page.breadcrumbs.map((c) => (
              <span key={c.slug}>
                <FiChevronRight aria-hidden />
                <Link to={`/p/${c.slug}`}>{c.title}</Link>
              </span>
            ))}
          </nav>

          <div className="page-head pv-head">
            <span className="pv-icon"><PageIcon name={page.icon} /></span>
            <h1 className="page-title ui-grow">{page.title}</h1>
            {isAdmin && (<>
            <button type="button" className="ui-icon-btn" aria-label={t("page.moveUp")} title={t("page.moveUp")} disabled={page.index === 0 || action.busy} onClick={() => move(-1)}>
              <FiArrowUp />
            </button>
            <button type="button" className="ui-icon-btn" aria-label={t("page.moveDown")} title={t("page.moveDown")} disabled={page.index >= page.siblings - 1 || action.busy} onClick={() => move(1)}>
              <FiArrowDown />
            </button>
            <button type="button" className="ui-icon-btn" aria-label={t("page.edit")} title={t("page.edit")} onClick={() => setForm("edit")}>
              <FiSettings />
            </button>
            <button type="button" className="ui-icon-btn is-danger" aria-label={t("page.delete")} title={t("page.delete")} onClick={remove}>
              <FiTrash2 />
            </button>
            </>)}
          </div>
          {page.description && <p className="page-text pv-desc">{page.description}</p>}
          {action.error && <p className="ui-form-error">{action.error}</p>}

          <div className="pv-branches">
            {page.children.map((c) => (
              <Link key={c.slug} to={`/p/${c.slug}`} className="pv-branch">
                <PageIcon name={c.icon} />
                <span>{c.title}</span>
                <span className="pv-branch-count">{c.record_count}</span>
                {c.children_count > 0 && (
                  <span className="pv-branch-count" title={t("page.newSub")}>
                    <FiCornerDownRight aria-hidden />{c.children_count}
                  </span>
                )}
              </Link>
            ))}
            {isAdmin && (
              <button type="button" className="pv-branch pv-branch-add" onClick={() => setForm("sub")}>
                <FiPlus /> {t("page.newSub")}
              </button>
            )}
          </div>

          <div className="ui-segmented pv-tabs">
            <button type="button" aria-pressed={tab === "records"} onClick={() => setParams({}, { replace: true })}>
              {t("page.records")} <span className="ui-badge">{page.record_count}</span>
            </button>
            <button type="button" aria-pressed={tab === "fields"} onClick={() => setParams({ tab: "fields" }, { replace: true })}>
              {t("page.fields")} <span className="ui-badge">{page.fields.length}</span>
            </button>
          </div>

          {tab === "fields" && <FieldList page={page} />}
          {tab === "records" && page.fields.length === 0 && (
            <div className="ui-state">
              <p className="ui-state-title">{t("page.noFields")}</p>
              {isAdmin && (
                <button type="button" className="btn btn-primary" onClick={() => setParams({ tab: "fields" }, { replace: true })}>
                  <FiPlus /> {t("page.addField")}
                </button>
              )}
            </div>
          )}
          {tab === "records" && page.fields.length > 0 && <RecordTable key={page.slug} page={page} onChanged={retry} />}

          <Modal open={form !== null} onClose={() => setForm(null)} title={form === "sub" ? t("page.newSubTitle", { title: page.title }) : t("page.edit")}>
            {form && (
              <PageForm
                page={form === "edit" ? page : undefined}
                parent={form === "sub" ? page.slug : undefined}
                onCancel={() => setForm(null)}
                onSaved={(saved) => {
                  setForm(null);
                  if (saved !== page.slug) navigate(`/p/${saved}`);
                }}
              />
            )}
          </Modal>
        </>
      )}
    </div>
  );
}
