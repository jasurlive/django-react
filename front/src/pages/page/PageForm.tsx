import { useState, type FormEvent } from "react";
import "../../css/pages.css";
import { useAction } from "../../hooks/POST/useAction";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { pagesChanged, useSchema } from "../../hooks/GET/usePages";
import { api } from "../../lib/api";
import { PAGE_ICONS } from "../../lib/icons";
import PageIcon from "../../shared/PageIcon";
import type { PageDetail } from "../../lib/types";

// create a page (top level, or a sub-page of `parent`) or edit one: name, icon, where it lives, record name.
// the server makes the slug, checks the move against the whole tree and refuses loops
export default function PageForm({ page, parent, onSaved, onCancel }: {
  page?: PageDetail;
  parent?: string; // slug: new page goes inside it
  onSaved: (slug: string) => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const save = useAction();
  const { data: schema } = useSchema();
  const icons = schema?.icons ?? Object.keys(PAGE_ICONS);
  const [data, setData] = useState({
    title: page?.title ?? "",
    description: page?.description ?? "",
    icon: page?.icon ?? "folder",
    title_field: page?.title_field ?? "",
    parent: page?.parent ?? "",
  });
  const set = (patch: Partial<typeof data>) => setData((d) => ({ ...d, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = { title: data.title, description: data.description, icon: data.icon };
    const saved = await save.run(async () => {
      if (!page) return api.post<PageDetail>("/pages/", { ...body, parent: parent ?? null });
      const updated = await api.patch<PageDetail>(`/pages/${page.slug}/`, { ...body, title_field: data.title_field });
      if ((page.parent ?? "") === data.parent) return updated;
      return api.post<PageDetail>(`/pages/${page.slug}/move/`, { parent: data.parent || null });
    });
    if (saved) {
      pagesChanged();
      onSaved(saved.slug);
    }
  }

  return (
    <form className="ui-form" onSubmit={submit}>
      <label className="ui-field">
        <span>{t("page.name")}</span>
        <input className="ui-control" value={data.title} onChange={(e) => set({ title: e.target.value })} required maxLength={80} autoFocus />
      </label>

      <div className="ui-field">
        <span>{t("page.icon")}</span>
        <div className="icon-grid" role="radiogroup" aria-label={t("page.icon")}>
          {icons.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={data.icon === name}
              aria-label={name}
              className="icon-choice"
              onClick={() => set({ icon: name })}
            >
              <PageIcon name={name} />
            </button>
          ))}
        </div>
      </div>

      <label className="ui-field">
        <span>{t("page.description")}</span>
        <input className="ui-control" value={data.description} onChange={(e) => set({ description: e.target.value })} maxLength={300} />
      </label>

      {page && (
        <div className="ui-form-row">
          <label className="ui-field">
            <span>{t("page.parent")}</span>
            <select className="ui-control" value={data.parent} onChange={(e) => set({ parent: e.target.value })}>
              <option value="">{t("page.top")}</option>
              {page.parent_options.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {"  ".repeat(o.depth)}{o.title}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-field">
            <span>{t("page.titleField")}</span>
            <select className="ui-control" value={data.title_field} onChange={(e) => set({ title_field: e.target.value })}>
              <option value="">{t("page.auto")}</option>
              {page.fields.map((f) => (
                <option key={f.key} value={f.key}>{f.label}</option>
              ))}
            </select>
          </label>
        </div>
      )}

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
