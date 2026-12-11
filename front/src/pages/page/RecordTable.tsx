import { useDeferredValue, useState } from "react";
import { FiArrowDown, FiArrowUp, FiDownload, FiPlus, FiSearch } from "react-icons/fi";
import { useRecords } from "../../hooks/GET/usePages";
import { useLocale } from "../../hooks/LOCAL/useLocale";
import { apiUrl } from "../../lib/api";
import { formatDate } from "../../lib/format";
import type { FileValue, PageDetail, RecordRow } from "../../lib/types";
import { fileUrl, isImage } from "../../lib/files";
import Modal from "../../shared/Modal";
import { EmptyState, ErrorState, Skeleton } from "../../shared/States";
import RecordForm from "./RecordForm";
import { useAuth } from "../../lib/auth";

// the records of one page: search, sort by any column, pages of 25, CSV. The server searches, sorts
// (numbers as numbers), paginates and sends display-ready cells; this only draws them
export default function RecordTable({ page, onChanged }: { page: PageDetail; onChanged: () => void }) {
  const { t } = useLocale();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("-number");
  const [pageNo, setPageNo] = useState(1);
  const q = useDeferredValue(search.trim());
  const { data, loading, error, retry } = useRecords(page.slug, { q, sort, page: pageNo });
  const [form, setForm] = useState<RecordRow | "new" | null>(null);
  const { canEdit } = useAuth(); // members open records read-only

  const sortBy = (key: string) => {
    setSort((s) => (s === key ? `-${key}` : key));
    setPageNo(1);
  };
  const arrow = (key: string) => (sort === key ? <FiArrowUp /> : sort === `-${key}` ? <FiArrowDown /> : null);
  const exportHref = apiUrl(`/pages/${page.slug}/records/export/?${new URLSearchParams({ q, sort })}`);

  return (
    <>
      <div className="ui-toolbar">
        <label className="ui-search ui-search-box">
          <FiSearch aria-hidden />
          <input
            className="ui-control"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPageNo(1);
            }}
            placeholder={t("common.search")}
            aria-label={t("common.search")}
          />
        </label>
        <a className="btn" href={exportHref} download title={t("page.export")} aria-label={t("page.export")}>
          <FiDownload /> <span className="btn-text">{t("page.export")}</span>
        </a>
        {canEdit && (
          <button type="button" className="btn btn-primary ui-toolbar-end" onClick={() => setForm("new")} aria-label={t("page.newRecord")}>
            <FiPlus /> <span className="btn-text">{t("page.newRecord")}</span>
          </button>
        )}
      </div>

      {loading && !data && <Skeleton rows={5} height="2.5rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}
      {data?.count === 0 && <EmptyState title={t(q ? "common.empty" : "page.noRecords")} />}

      {data && data.count > 0 && (
        <div className="ui-table-wrap">
          <table className="ui-table records-table">
            <thead>
              <tr>
                <th>
                  <button type="button" className="th-sort" onClick={() => sortBy("number")}>#{arrow("number")}</button>
                </th>
                {data.columns.map((c) => (
                  <th key={c.key}>
                    <button type="button" className="th-sort" onClick={() => sortBy(c.key)}>{c.label}{arrow(c.key)}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.results.map((r) => (
                <tr key={r.id} onClick={() => setForm(r)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setForm(r)}>
                  <td className="ui-muted">{r.number}</td>
                  {data.columns.map((c) => (
                    <td key={c.key} className={c.type === "integer" || c.type === "decimal" ? "is-num" : ""}>
                      {c.type === "file" ? (
                        <FilesCell files={r.data[c.key]} text={r.display[c.key]} />
                      ) : c.type === "datetime" && r.data[c.key] ? (
                        formatDate(String(r.data[c.key]))
                      ) : (
                        r.display[c.key]
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="ui-pager">
          <button type="button" className="btn btn-sm" disabled={data.page <= 1} onClick={() => setPageNo(data.page - 1)}>{t("page.prev")}</button>
          <span className="ui-muted">{data.page} / {data.pages}</span>
          <button type="button" className="btn btn-sm" disabled={data.page >= data.pages} onClick={() => setPageNo(data.page + 1)}>{t("page.next")}</button>
        </div>
      )}

      <Modal open={form !== null} onClose={() => setForm(null)} title={form === "new" ? page.title : canEdit ? t("page.editRecord") : page.title}>
        {form && (
          <RecordForm
            readOnly={!canEdit}
            slug={page.slug}
            fields={page.fields}
            record={form === "new" ? undefined : form}
            onCancel={() => setForm(null)}
            onSaved={() => {
              setForm(null);
              retry();
              onChanged();
            }}
          />
        )}
      </Modal>
    </>
  );
}

// up to 3 image thumbnails, then "+n"; files that aren't images show their names
function FilesCell({ files, text }: { files: unknown; text: string }) {
  const list = Array.isArray(files) ? (files as FileValue[]) : [];
  const images = list.filter(isImage);
  if (!images.length) return <>{text}</>;
  const rest = list.length - Math.min(images.length, 3);
  return (
    <span className="cell-files" title={text}>
      {images.slice(0, 3).map((f) => <img key={f.id} src={fileUrl(f)} alt={f.name} loading="lazy" />)}
      {rest > 0 && <span className="ui-muted">+{rest}</span>}
    </span>
  );
}
