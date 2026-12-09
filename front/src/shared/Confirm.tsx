import { useSyncExternalStore } from "react";
import { FiAlertTriangle } from "react-icons/fi";
import { useLocale } from "../hooks/LOCAL/useLocale";
import Modal from "./Modal";

import { answerConfirm as answer, getPendingConfirm, subscribeConfirm } from "../lib/confirm";

// draws the question asked with confirmDialog() (lib/confirm.ts): the app's own dialog, never the browser's
export function ConfirmHost() {
  const ask = useSyncExternalStore(subscribeConfirm, getPendingConfirm);
  const { t } = useLocale();

  return (
    <Modal open={!!ask} onClose={() => answer(false)} title={ask?.title ?? t("confirm.title")}>
      {ask && (
        <div className="ui-confirm">
          <p className="ui-confirm-text">
            {ask.danger && <FiAlertTriangle className="ui-confirm-icon" aria-hidden />}
            <span>{ask.text}</span>
          </p>
          <div className="ui-form-actions">
            <button type="button" className="btn" onClick={() => answer(false)}>
              {t("common.cancel")}
            </button>
            <button type="button" className={`btn ${ask.danger ? "btn-danger" : "btn-primary"}`} onClick={() => answer(true)} autoFocus>
              {ask.confirmLabel ?? (ask.danger ? t("common.delete") : t("confirm.ok"))}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
