import { useEffect, useRef, type ReactNode } from "react";
import { FiX } from "react-icons/fi";
import { useLocale } from "../hooks/LOCAL/useLocale";

// native <dialog>: focus trap, Esc to close and a backdrop for free. a bottom sheet on phones (see forms.css)
export default function Modal({ open, onClose, title, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLocale();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="ui-modal"
      onClose={onClose}
      // a click on the backdrop lands on the <dialog> itself, not on its content
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
    >
      <div className="ui-modal-inner">
        <header className="ui-modal-head">
          <h2 className="ui-modal-title">{title}</h2>
          <button type="button" className="ui-icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <FiX />
          </button>
        </header>
        {open && children}
      </div>
    </dialog>
  );
}
