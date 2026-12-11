import { useState } from "react";
import { FiArrowDown, FiArrowUp, FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { useAction } from "../../hooks/POST/useAction";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { pagesChanged } from "../../hooks/GET/usePages";
import { api } from "../../lib/api";
import type { FieldDef, PageDetail } from "../../lib/types";
import type { MessageKey } from "../../locales";
import Modal from "../../shared/Modal";
import { EmptyState } from "../../shared/States";
import FieldEditor from "./FieldEditor";
import { confirmDialog } from "../../lib/confirm";
import { useAuth } from "../../lib/auth";

// the page's fields in form order: add, edit, move, delete. Deleting a field also removes its values
// from every record (the server does it, see services.delete_field)
export default function FieldList({ page }: { page: PageDetail }) {
  const { t } = useLocale();
  const action = useAction();
  const { isAdmin } = useAuth(); // fields are page structure: admins only
  const [form, setForm] = useState<FieldDef | "new" | null>(null);
  const fields = page.fields;

  async function move(index: number, step: number) {
    const order = fields.map((f) => f.id);
    [order[index], order[index + step]] = [order[index + step], order[index]];
    if (await action.run(() => api.post(`/pages/${page.slug}/fields/reorder/`, { order }))) pagesChanged();
  }

  async function remove(field: FieldDef) {
    if (!(await confirmDialog({ text: t("common.confirmDelete") }))) return;
    if (await action.run(() => api.delete(`/fields/${field.id}/`).then(() => true))) pagesChanged();
  }

  const close = () => setForm(null);

  return (
    <>
      {isAdmin && (
        <div className="ui-toolbar">
          <button type="button" className="btn btn-primary ui-toolbar-end" onClick={() => setForm("new")}>
            <FiPlus /> {t("page.addField")}
          </button>
        </div>
      )}

      {action.error && <p className="ui-form-error">{action.error}</p>}
      {fields.length === 0 && <EmptyState title={t("page.noFields")} text={t("page.noFieldsHint")} />}

      {fields.length > 0 && (
        <ul className="field-list">
          {fields.map((f, i) => (
            <li key={f.id} className="field-row">
              <div className="ui-grow">
                <strong>{f.label}{f.required && <b className="field-required"> *</b>}</strong>
                <span className="ui-muted"> {f.key}{f.reference_page_title && ` → ${f.reference_page_title}`}</span>
              </div>
              <span className="ui-badge">{t(`ftype.${f.type}` as MessageKey)}</span>
              {isAdmin && <div className="field-actions">
                <button type="button" className="ui-icon-btn" aria-label={t("page.moveUp")} disabled={i === 0 || action.busy} onClick={() => move(i, -1)}>
                  <FiArrowUp />
                </button>
                <button type="button" className="ui-icon-btn" aria-label={t("page.moveDown")} disabled={i === fields.length - 1 || action.busy} onClick={() => move(i, 1)}>
                  <FiArrowDown />
                </button>
                <button type="button" className="ui-icon-btn" aria-label={t("common.edit")} onClick={() => setForm(f)}>
                  <FiEdit2 />
                </button>
                <button type="button" className="ui-icon-btn is-danger" aria-label={t("common.delete")} onClick={() => remove(f)}>
                  <FiTrash2 />
                </button>
              </div>}
            </li>
          ))}
        </ul>
      )}

      <Modal open={form !== null} onClose={close} title={t(form === "new" ? "field.new" : "field.edit")}>
        {form && (
          <FieldEditor
            slug={page.slug}
            field={form === "new" ? undefined : form}
            locked={form !== "new" && page.record_count > 0}
            onCancel={close}
            onSaved={close}
          />
        )}
      </Modal>
    </>
  );
}
