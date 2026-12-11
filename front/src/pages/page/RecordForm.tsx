import { useState, type FormEvent } from "react";
import { FiTrash2 } from "react-icons/fi";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { ApiError, api, errorText } from "../../lib/api";
import type { FieldDef, RecordRow } from "../../lib/types";
import FieldInput from "./FieldInput";
import { confirmDialog } from "../../lib/confirm";

// add or edit one record. The form is drawn from the page's fields; the server validates the values
// and answers {"data": {"<key>": ["message"]}}, shown under each input
export default function RecordForm({ slug, fields, record, readOnly = false, onSaved, onCancel }: {
  slug: string;
  fields: FieldDef[];
  record?: RecordRow;
  readOnly?: boolean; // members: look, don't change
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, record ? record.data[f.key] : f.default])),
  );
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(request: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await request();
      onSaved();
    } catch (err) {
      const perField = err instanceof ApiError ? (err.data as { data?: unknown } | null)?.data : null;
      if (perField && typeof perField === "object" && !Array.isArray(perField)) setErrors(perField as Record<string, string[]>);
      else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = { data: values };
    run(() => (record ? api.put(`/records/${record.id}/`, body) : api.post(`/pages/${slug}/records/`, body)));
  }

  async function remove() {
    if (record && (await confirmDialog({ text: t("common.confirmDelete") }))) run(() => api.delete(`/records/${record.id}/`));
  }

  return (
    <form className="ui-form record-form" onSubmit={submit} noValidate>
      <fieldset className="record-grid" disabled={readOnly}>
        {fields.map((field) => {
          const id = `f-${field.key}`;
          const fieldErrors = errors[field.key];
          return (
            <div key={field.key} className={`ui-field ${field.width === "half" ? "is-half" : ""} ${fieldErrors ? "has-error" : ""}`}>
              {field.type !== "boolean" && (
                <label htmlFor={id}>
                  {field.label}
                  {field.required && <b className="field-required" aria-hidden> *</b>}
                </label>
              )}
              <FieldInput
                field={field}
                id={id}
                value={values[field.key]}
                label={record?.display[field.key]}
                onChange={(value) => setValues((v) => ({ ...v, [field.key]: value }))}
              />
              {fieldErrors ? <span className="field-error">{fieldErrors.join(" ")}</span> : field.help_text && <span className="ui-hint">{field.help_text}</span>}
            </div>
          );
        })}
      </fieldset>

      {error && <p className="ui-form-error">{error}</p>}
      <div className="ui-form-actions">
        {record && !readOnly && (
          <button type="button" className="btn btn-danger record-delete" onClick={remove} disabled={busy}>
            <FiTrash2 /> {t("common.delete")}
          </button>
        )}
        <button type="button" className="btn" onClick={onCancel}>{t(readOnly ? "common.close" : "common.cancel")}</button>
        {!readOnly && (
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? t("common.saving") : t("common.save")}
          </button>
        )}
      </div>
    </form>
  );
}
