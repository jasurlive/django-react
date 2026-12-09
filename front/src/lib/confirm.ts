// the app's own "are you sure?" dialog. Never use the browser's confirm() / alert() / prompt():
//   if (!(await confirmDialog({ text: "Delete this?" }))) return;
// shared/Confirm.tsx (<ConfirmHost />, mounted in app/App.tsx) draws it; one question at a time.
export type Ask = { title?: string; text: string; confirmLabel?: string; danger?: boolean }
export type Pending = Ask & { resolve: (ok: boolean) => void }

let pending: Pending | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function confirmDialog(ask: Ask): Promise<boolean> {
  pending?.resolve(false) // a newer question replaces an unanswered one
  return new Promise((resolve) => {
    pending = { danger: true, ...ask, resolve }
    emit()
  })
}

export function answerConfirm(ok: boolean) {
  const current = pending
  pending = null
  emit()
  current?.resolve(ok)
}

export const getPendingConfirm = () => pending

export const subscribeConfirm = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
