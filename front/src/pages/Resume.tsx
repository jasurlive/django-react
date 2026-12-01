import { useState, type FormEvent } from "react";
import { FiDownload, FiPlus, FiSave, FiTrash2, FiX } from "react-icons/fi";
import "../css/resume.css";
import {
  useGetResumes,
  type Education,
  type Experience,
  type Resume as ResumeRow,
  type ResumeData,
} from "../hooks/GET/useGetResumes";
import { useAction } from "../hooks/POST/useAction";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { api, apiUrl } from "../lib/api";
import type { MessageKey } from "../locales";
import { ErrorState, Skeleton } from "../shared/States";

const EMPTY: ResumeData = {
  name: "", headline: "", email: "", phone: "", location: "", website: "",
  summary: "", skills: [], experience: [], education: [],
};
const NEW_JOB: Experience = { role: "", company: "", start: "", end: "", text: "" };
const NEW_SCHOOL: Education = { school: "", degree: "", start: "", end: "" };

const toData = ({ id: _id, created: _c, updated: _u, ...data }: ResumeRow): ResumeData => data;

// CV builder: edit on the left, live preview on the right (tabs on phones).
// "Download PDF" saves, then the backend renders the PDF (apps/resumes/pdf.py)
export default function Resume() {
  const { t, locale } = useLocale();
  const { data: resumes, loading, error, retry } = useGetResumes();
  const save = useAction();
  const [id, setId] = useState<number | null>(null);
  const [cv, setCv] = useState<ResumeData>(EMPTY);
  const [skills, setSkills] = useState(""); // typed as text, sent as a list
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [picked, setPicked] = useState(false);

  function open(r: ResumeRow | null) {
    setId(r?.id ?? null);
    setCv(r ? toData(r) : EMPTY);
    setSkills(r ? r.skills.join(", ") : "");
    setDirty(false);
    save.clearError();
  }

  // open the most recent resume once the list first arrives (state set during render, no effect needed)
  if (!picked && resumes) {
    setPicked(true);
    if (resumes[0]) open(resumes[0]);
  }

  const update = (patch: Partial<ResumeData>) => {
    setCv((c) => ({ ...c, ...patch }));
    setDirty(true);
  };

  const data = (): ResumeData => ({ ...cv, skills: skills.split(",").map((s) => s.trim()).filter(Boolean) });

  async function persist() {
    const saved = await save.run(() =>
      id ? api.put<ResumeRow>(`/resumes/${id}/`, data()) : api.post<ResumeRow>("/resumes/", data()),
    );
    if (saved) {
      setId(saved.id);
      setDirty(false);
      retry();
    }
    return saved;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    await persist();
  }

  async function download() {
    if (!cv.name.trim()) return save.run(() => Promise.reject(new Error(t("resume.nameRequired"))));
    const saved = dirty || !id ? await persist() : { id };
    // the response is an attachment, so the browser downloads it and stays on this page
    if (saved) window.location.href = apiUrl(`/resumes/${saved.id}/pdf/?lang=${locale}`);
  }

  async function remove() {
    if (!id || !confirm(t("common.confirmDelete"))) return;
    if (await save.run(() => api.delete(`/resumes/${id}/`).then(() => true))) {
      open(null);
      retry();
    }
  }

  const listUpdate = <K extends "experience" | "education">(key: K, i: number, patch: Partial<ResumeData[K][number]>) =>
    update({ [key]: cv[key].map((item, j) => (j === i ? { ...item, ...patch } : item)) } as Partial<ResumeData>);
  const listRemove = (key: "experience" | "education", i: number) =>
    update({ [key]: cv[key].filter((_, j) => j !== i) } as Partial<ResumeData>);

  const field = (key: keyof ResumeData, label: MessageKey, type = "text") => (
    <label className="ui-field">
      <span>{t(label)}</span>
      <input
        className="ui-control"
        type={type}
        value={cv[key] as string}
        onChange={(e) => update({ [key]: e.target.value })}
        required={key === "name"}
      />
    </label>
  );

  return (
    <div className="page-container resume">
      <div className="resume-toolbar">
        <h1 className="page-title">{t("resume.title")}</h1>
        <select
          className="ui-control resume-pick"
          value={id ?? ""}
          onChange={(e) => open(resumes?.find((r) => r.id === Number(e.target.value)) ?? null)}
          aria-label={t("resume.pick")}
        >
          <option value="">{t("resume.new")}…</option>
          {resumes?.map((r) => (
            <option key={r.id} value={r.id}>{r.name || t("resume.untitled")}</option>
          ))}
        </select>
        <div className="resume-actions">
          <button type="button" className="btn" onClick={() => open(null)} aria-label={t("resume.new")} title={t("resume.new")}>
            <FiPlus />
          </button>
          {id && (
            <button type="button" className="btn btn-danger" onClick={remove} aria-label={t("common.delete")} title={t("common.delete")}>
              <FiTrash2 />
            </button>
          )}
          <button type="submit" form="resume-form" className="btn" disabled={save.busy || (!dirty && id !== null)}>
            <FiSave /> {dirty || !id ? t("common.save") : t("resume.saved")}
          </button>
          <button type="button" className="btn btn-primary" onClick={download} disabled={save.busy}>
            <FiDownload /> PDF
          </button>
        </div>
      </div>

      {save.error && <p className="ui-form-error">{save.error}</p>}
      {loading && !resumes && <Skeleton rows={4} height="3rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}

      <div className="ui-segmented resume-tabs" role="group">
        <button type="button" aria-pressed={tab === "edit"} onClick={() => setTab("edit")}>{t("resume.edit")}</button>
        <button type="button" aria-pressed={tab === "preview"} onClick={() => setTab("preview")}>{t("resume.preview")}</button>
      </div>

      <div className={`resume-layout show-${tab}`}>
        <form id="resume-form" className="ui-form resume-form" onSubmit={submit}>
          <fieldset className="resume-group">
            <div className="ui-form-row">
              {field("name", "resume.name")}
              {field("headline", "resume.headline")}
            </div>
            <div className="ui-form-row">
              {field("email", "resume.email", "email")}
              {field("phone", "resume.phone", "tel")}
            </div>
            <div className="ui-form-row">
              {field("location", "resume.location")}
              {field("website", "resume.website")}
            </div>
          </fieldset>

          <fieldset className="resume-group">
            <legend>{t("resume.summary")}</legend>
            <textarea
              className="ui-control"
              rows={3}
              value={cv.summary}
              onChange={(e) => update({ summary: e.target.value })}
              aria-label={t("resume.summary")}
            />
          </fieldset>

          <fieldset className="resume-group">
            <legend>{t("resume.experience")}</legend>
            {cv.experience.map((job, i) => (
              <div key={i} className="resume-item">
                <button type="button" className="ui-icon-btn resume-remove" aria-label={t("resume.remove")} onClick={() => listRemove("experience", i)}>
                  <FiX />
                </button>
                <div className="ui-form-row">
                  <input className="ui-control" placeholder={t("resume.role")} value={job.role} onChange={(e) => listUpdate("experience", i, { role: e.target.value })} />
                  <input className="ui-control" placeholder={t("resume.company")} value={job.company} onChange={(e) => listUpdate("experience", i, { company: e.target.value })} />
                </div>
                <div className="ui-form-row">
                  <input className="ui-control" placeholder={t("resume.start")} value={job.start} onChange={(e) => listUpdate("experience", i, { start: e.target.value })} />
                  <input className="ui-control" placeholder={t("resume.end")} value={job.end} onChange={(e) => listUpdate("experience", i, { end: e.target.value })} />
                </div>
                <textarea className="ui-control" rows={2} placeholder={t("resume.text")} value={job.text} onChange={(e) => listUpdate("experience", i, { text: e.target.value })} />
              </div>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => update({ experience: [...cv.experience, NEW_JOB] })}>
              <FiPlus /> {t("resume.addExperience")}
            </button>
          </fieldset>

          <fieldset className="resume-group">
            <legend>{t("resume.education")}</legend>
            {cv.education.map((school, i) => (
              <div key={i} className="resume-item">
                <button type="button" className="ui-icon-btn resume-remove" aria-label={t("resume.remove")} onClick={() => listRemove("education", i)}>
                  <FiX />
                </button>
                <div className="ui-form-row">
                  <input className="ui-control" placeholder={t("resume.degree")} value={school.degree} onChange={(e) => listUpdate("education", i, { degree: e.target.value })} />
                  <input className="ui-control" placeholder={t("resume.school")} value={school.school} onChange={(e) => listUpdate("education", i, { school: e.target.value })} />
                </div>
                <div className="ui-form-row">
                  <input className="ui-control" placeholder={t("resume.start")} value={school.start} onChange={(e) => listUpdate("education", i, { start: e.target.value })} />
                  <input className="ui-control" placeholder={t("resume.end")} value={school.end} onChange={(e) => listUpdate("education", i, { end: e.target.value })} />
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => update({ education: [...cv.education, NEW_SCHOOL] })}>
              <FiPlus /> {t("resume.addEducation")}
            </button>
          </fieldset>

          <fieldset className="resume-group">
            <legend>{t("resume.skills")}</legend>
            <input
              className="ui-control"
              value={skills}
              onChange={(e) => {
                setSkills(e.target.value);
                setDirty(true);
              }}
              placeholder="React, Python, Figma"
              aria-label={t("resume.skills")}
            />
          </fieldset>
        </form>

        <Preview cv={{ ...cv, skills: skills.split(",").map((s) => s.trim()).filter(Boolean) }} />
      </div>
    </div>
  );
}

// HTML copy of the PDF layout, so you see the result while typing
function Preview({ cv }: { cv: ResumeData }) {
  const { t } = useLocale();
  const contact = [cv.email, cv.phone, cv.location, cv.website].filter(Boolean);
  const dates = (x: { start: string; end: string }) => [x.start, x.end].filter(Boolean).join(" – ");

  return (
    <div className="resume-paper-wrap">
      <article className="resume-paper" aria-label={t("resume.preview")}>
        <h2 className="cv-name">{cv.name || t("resume.name")}</h2>
        {cv.headline && <p className="cv-headline">{cv.headline}</p>}
        {contact.length > 0 && <p className="cv-contact">{contact.join("  ·  ")}</p>}

        {cv.summary && (
          <section>
            <h3 className="cv-section">{t("resume.summary")}</h3>
            <p className="cv-text">{cv.summary}</p>
          </section>
        )}

        {cv.experience.some((j) => j.role || j.company) && (
          <section>
            <h3 className="cv-section">{t("resume.experience")}</h3>
            {cv.experience.map((j, i) => (
              <div key={i} className="cv-entry">
                <div className="cv-entry-head">
                  <strong>{j.role}</strong>
                  <span>{dates(j)}</span>
                </div>
                {j.company && <p className="cv-sub">{j.company}</p>}
                {j.text && <p className="cv-text">{j.text}</p>}
              </div>
            ))}
          </section>
        )}

        {cv.education.some((e) => e.school || e.degree) && (
          <section>
            <h3 className="cv-section">{t("resume.education")}</h3>
            {cv.education.map((e, i) => (
              <div key={i} className="cv-entry">
                <div className="cv-entry-head">
                  <strong>{e.degree || e.school}</strong>
                  <span>{dates(e)}</span>
                </div>
                {e.degree && e.school && <p className="cv-sub">{e.school}</p>}
              </div>
            ))}
          </section>
        )}

        {cv.skills.length > 0 && (
          <section>
            <h3 className="cv-section">{t("resume.skills")}</h3>
            <p className="cv-text">{cv.skills.join("  ·  ")}</p>
          </section>
        )}
      </article>
    </div>
  );
}
