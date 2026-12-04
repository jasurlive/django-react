import { useDeferredValue, useState } from "react";
import { FiX } from "react-icons/fi";
import { useGet } from "../../hooks/GET/useGet";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import type { FieldDef, RecordList } from "../../lib/types";
import FileInput from "./FileInput";

type Props = {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  label?: string; // shown title of the linked record (reference fields)
  id?: string;
};

// one input per field type. It only collects what the person typed: the server cleans and checks it
// (services.clean_data) and sends back per-field errors
export default function FieldInput({ field, value, onChange, label, id }: Props) {
  const text = value == null ? "" : String(value);
  const common = { id, className: "ui-control", placeholder: field.placeholder || undefined };

  switch (field.type) {
    case "textarea":
      return <textarea {...common} value={text} onChange={(e) => onChange(e.target.value)} rows={3} />;
    case "integer":
      return <input {...common} type="number" inputMode="numeric" step={1} value={text} onChange={(e) => onChange(e.target.value)} />;
    case "decimal":
      return <input {...common} inputMode="decimal" value={text} onChange={(e) => onChange(e.target.value)} />;
    case "date":
      return <input {...common} type="date" value={text} onChange={(e) => onChange(e.target.value)} />;
    case "datetime":
      return <input {...common} type="datetime-local" value={toLocalInput(text)} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : "")} />;
    case "boolean":
      return (
        <label className="ui-check">
          <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          {field.label}
        </label>
      );
    case "select":
      return (
        <select {...common} value={text} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case "multiselect": {
      const picked = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="field-choices" id={id}>
          {field.options.map((o) => (
            <label key={o.value} className="ui-check">
              <input
                type="checkbox"
                checked={picked.includes(o.value)}
                onChange={(e) => onChange(e.target.checked ? [...picked, o.value] : picked.filter((v) => v !== o.value))}
              />
              {o.label}
            </label>
          ))}
        </div>
      );
    }
    case "file":
      return <FileInput field={field} value={value} onChange={onChange} id={id} />;
    case "reference":
      return <ReferencePicker field={field} value={value as number | null} label={label} onChange={onChange} id={id} />;
    default: {
      const type = { email: "email", url: "url", phone: "tel" }[field.type as string] ?? "text";
      return <input {...common} type={type} value={text} onChange={(e) => onChange(e.target.value)} />;
    }
  }
}

// "2026-12-04T09:30:00Z" -> "2026-12-04T10:30" in the viewer's time zone (what datetime-local shows)
function toLocalInput(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// pick a record of another page: type to search (the server searches), click a result
function ReferencePicker({ field, value, label, onChange, id }: {
  field: FieldDef;
  value: number | null;
  label?: string;
  onChange: (value: unknown) => void;
  id?: string;
}) {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(label ?? "");
  const q = useDeferredValue(query.trim());
  const path = open && field.reference_page
    ? `/pages/${field.reference_page}/records/?page_size=20&sort=title&q=${encodeURIComponent(q)}`
    : null;
  const results = useGet<RecordList>(path).data?.results;

  if (value && !open) {
    return (
      <div className="ref-picked">
        <button type="button" className="ui-control ref-value" id={id} onClick={() => setOpen(true)}>
          {shown || `#${value}`}
        </button>
        <button type="button" className="ui-icon-btn" aria-label={t("common.delete")} onClick={() => onChange(null)}>
          <FiX />
        </button>
      </div>
    );
  }

  return (
    <div className="ref-picker">
      <input
        id={id}
        className="ui-control"
        type="search"
        value={query}
        placeholder={`${t("field.pick")} ${field.reference_page_title ?? ""}`}
        onFocus={() => setOpen(true)}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      />
      {open && results && (
        <ul className="ref-results">
          {results.length === 0 && <li className="ui-muted">{t("common.empty")}</li>}
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(r.id);
                  setShown(r.title);
                  setQuery("");
                  setOpen(false);
                }}
              >
                <span className="ui-muted">#{r.number}</span> {r.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
