import { useEffect, useRef, useState } from "react";
import { ErrorMessage } from "./Shared.jsx";

export default function GroupDialog({
  title,
  action,
  onCancel,
  onSave,
  children,
}) {
  const dialog = useRef(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    const data = new FormData(event.currentTarget);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(data);
      onCancel();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="confirm-dialog group-dialog"
      aria-labelledby="group-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!lock.current) onCancel();
      }}
    >
      <h2 id="group-title">{title}</h2>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {children}
          <ErrorMessage>{error}</ErrorMessage>
          <div className="actions">
            <button
              className="button secondary"
              type="button"
              onClick={onCancel}
            >
              Cancelar
            </button>
            <button className="button" type="submit">
              {busy ? "Salvando…" : action}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
