import { useState, type FormEvent } from "react";
import { useAction } from "../../hooks/POST/useAction";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { pagesChanged, usePages, useSchema } from "../../hooks/GET/usePages";
import { api } from "../../lib/api";
import type { FieldDef, FieldType, Schema } from "../../lib/types";
import type { MessageKey } from "../../locales";
import { Skeleton } from "../../shared/States";
import FieldInput from "./FieldInput";

// add or edit a field. Types and the rules each type accepts come from /api/schema/
// (back/apps/pages/fieldtypes.py): a validator added there shows up here without frontend work.
// The server checks the whole definition (bad regex, min > max, no options...) and refuses broken ones.
export default function FieldEditor({ slug, field, locked, onSaved, onCancel }: {
  slug: string;
  field?: FieldDef;
  locked: boolean; // the page has records: key and type can't change
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { data: schema } = useSchema();
  if (!schema) return <Skeleton rows={6} height="2.5rem" />;
  return <Editor schema={schema} slug={slug} field={field} locked={locked} onSaved={onSaved} onCancel={onCancel} />;
}

function Editor({ schema, slug, field, locked, onSaved, onCancel }: {
  schema: Schema;
  slug: string;
  field?: FieldDef;
  locked: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const save = useAction();
  const { data: pages } = usePages();
  const [d, setD] = useState({
    label: field?.label ?? "",
    key: field?.key ?? "",
    type: field?.type ?? ("text" as FieldType),
    required: field?.required ?? false,
    show_in_list: field?.show_in_list ?? true,
    half: field?.width === "half",
    help_text: field?.help_text ?? "",
    placeholder: field?.placeholder ?? "",
    default: field?.default ?? null,
    options: (field?.options ?? []).map((o) => o.label).join("\n"),
    reference_page: field?.reference_page ?? "",
    validators: { ...(field?.validators ?? {}) } as Record<string, unknown>,
  });
  const set = (patch: Partial<typeof d>) => setD((v) => ({ ...v, ...patch }));
  const spec = schema.types.find((x) => x.value === d.type)!;
  const kinds = Object.fromEntries(schema.validators.map((v) => [v.name, v]));
  const tr = (key: string, fallback: string) => {
    const text = t(key as MessageKey);
    return text === key ? fallback : text;
  };

  // option labels may be edited: keep the stored value of an option whose label didn't change
  const optionValues = new Map((field?.options ?? []).map((o) => [o.label, o.value]));
  const options = d.options.split("\n").map((s) => s.trim()).filter(Boolean).map((label) => ({ value: optionValues.get(label) ?? label, label }));

  const draft = { ...(field ?? {}), type: d.type, label: d.label, options, placeholder: "" } as FieldDef;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = {
      label: d.label, key: d.key, type: d.type, required: d.required, show_in_list: d.show_in_list,
      width: d.half ? "half" : "full", help_text: d.help_text, placeholder: d.placeholder, default: d.default,
      options: spec.needs_options ? options : [],
      reference_page: spec.needs_reference ? d.reference_page || null : null,
      validators: Object.fromEntries(Object.entries(d.validators).filter(([name]) => spec.validators.includes(name))),
    };
    const ok = await save.run(() => (field ? api.patch(`/fields/${field.id}/`, body) : api.post(`/pages/${slug}/fields/`, body)));
    if (ok) {
      pagesChanged();
      onSaved();
    }
  }

  const setRule = (name: string, value: unknown) => set({ validators: { ...d.validators, [name]: value } });

  return (
    <form className="ui-form" onSubmit={submit}>
      <div className="ui-form-row">
        <label className="ui-field">
          <span>{t("field.label")}</span>
          <input className="ui-control" value={d.label} onChange={(e) => set({ label: e.target.value })} required maxLength={80} autoFocus />
        </label>
        <label className="ui-field">
          <span>{t("field.type")}</span>
          <select
            className="ui-control"
            value={d.type}
            disabled={locked}
            onChange={(e) => set({ type: e.target.value as FieldType, validators: {}, default: null })}
          >
            {schema.types.map((x) => <option key={x.value} value={x.value}>{tr(`ftype.${x.value}`, x.label)}</option>)}
          </select>
        </label>
      </div>

      {spec.needs_options && (
        <label className="ui-field">
          <span>{t("field.options")} <i className="ui-hint">· {t("field.optionsHint")}</i></span>
          <textarea className="ui-control" value={d.options} onChange={(e) => set({ options: e.target.value })} rows={4} required />
        </label>
      )}

      {spec.needs_reference && (
        <label className="ui-field">
          <span>{t("field.link")}</span>
          <select className="ui-control" value={d.reference_page} onChange={(e) => set({ reference_page: e.target.value })} required>
            <option value="">{t("field.pick")}</option>
            {pages?.map((p) => (
              <option key={p.slug} value={p.slug}>{"  ".repeat(p.depth)}{p.title}</option>
            ))}
          </select>
        </label>
      )}

      <div className="field-flags">
        {d.type !== "boolean" && (
          <label className="ui-check">
            <input type="checkbox" checked={d.required} onChange={(e) => set({ required: e.target.checked })} />
            {t("field.required")}
          </label>
        )}
        <label className="ui-check">
          <input type="checkbox" checked={d.show_in_list} onChange={(e) => set({ show_in_list: e.target.checked })} />
          {t("field.inList")}
        </label>
        <label className="ui-check">
          <input type="checkbox" checked={d.half} onChange={(e) => set({ half: e.target.checked })} />
          {t("field.half")}
        </label>
      </div>

      {spec.validators.length > 0 && (
        <fieldset className="field-rules">
          <legend>{t("field.rules")}</legend>
          {spec.validators.map((name) => {
            const kind = kinds[name]?.kind;
            const label = tr(`fval.${name}`, kinds[name]?.label ?? name);
            const value = d.validators[name];
            if (kind === "kinds") {
              const picked = Array.isArray(value) ? (value as string[]) : [];
              return (
                <div key={name} className="ui-field is-wide">
                  <span>{label} <i className="ui-hint">· {t("file.anyHint")}</i></span>
                  <div className="field-choices">
                    {schema.file_kinds.map((k) => (
                      <label key={k.value} className="ui-check" title={k.extensions.join(", ")}>
                        <input
                          type="checkbox"
                          checked={picked.includes(k.value)}
                          onChange={(e) => setRule(name, e.target.checked ? [...picked, k.value] : picked.filter((x) => x !== k.value))}
                        />
                        {tr(`fkind.${k.value}`, k.label)}
                      </label>
                    ))}
                  </div>
                </div>
              );
            }
            if (kind === "bool") {
              return (
                <label key={name} className="ui-check">
                  <input type="checkbox" checked={value === true} onChange={(e) => setRule(name, e.target.checked)} />
                  {label}
                </label>
              );
            }
            const input = kind === "int" || kind === "number" ? "number" : kind === "date" ? "date" : "text";
            const shown = Array.isArray(value) ? value.join(", ") : value == null ? "" : String(value);
            return (
              <label key={name} className={`ui-field ${kind === "regex" || kind === "string" || kind === "list" || kind === "extensions" ? "is-wide" : ""}`}>
                <span>{label}</span>
                <input
                  className="ui-control"
                  type={input}
                  step={kind === "number" ? "any" : undefined}
                  value={shown}
                  placeholder={kind === "extensions" ? t("file.extHint") : undefined}
                  autoCapitalize={kind === "extensions" ? "none" : undefined}
                  onChange={(e) => setRule(name, input === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)}
                />
              </label>
            );
          })}
        </fieldset>
      )}

      <details className="field-more">
        <summary>{t("field.key")} · {t("field.help")} · {t("field.default")}</summary>
        <div className="ui-form">
          <label className="ui-field">
            <span>{t("field.key")}</span>
            <input
              className="ui-control"
              value={d.key}
              onChange={(e) => set({ key: e.target.value })}
              disabled={locked}
              placeholder={t("field.keyAuto")}
              pattern="[a-z][a-z0-9_]*"
              maxLength={50}
              autoCapitalize="none"
            />
          </label>
          <div className="ui-form-row">
            <label className="ui-field">
              <span>{t("field.help")}</span>
              <input className="ui-control" value={d.help_text} onChange={(e) => set({ help_text: e.target.value })} maxLength={200} />
            </label>
            <label className="ui-field">
              <span>{t("field.placeholder")}</span>
              <input className="ui-control" value={d.placeholder} onChange={(e) => set({ placeholder: e.target.value })} maxLength={100} />
            </label>
          </div>
          {d.type !== "reference" && d.type !== "file" && (
            <div className="ui-field">
              <span>{t("field.default")}</span>
              <FieldInput field={draft} value={d.default} onChange={(value) => set({ default: value })} />
            </div>
          )}
          {locked && <p className="ui-hint">{t("field.locked")}</p>}
        </div>
      </details>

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
