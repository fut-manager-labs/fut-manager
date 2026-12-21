import { useEffect, useRef } from "react";
import { ErrorMessage } from "./Shared.jsx";
import { Link } from "react-router-dom";

export default function ConfirmDialog({
  athlete,
  busy,
  error,
  onCancel,
  onConfirm,
  title = "Excluir atleta?",
  description,
  hint,
}) {
  const dialog = useRef(null);
  const cancel = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    cancel.current?.focus();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby="delete-title"
      aria-describedby="delete-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id="delete-title">{title}</h2>
      <p id="delete-description">
        {description || (
          <>
            Você está excluindo <strong>{athlete.nome}</strong> (#{athlete.id}).
            Esta ação não pode ser desfeita.
          </>
        )}
      </p>
      <p className="hint">
        {hint || (
          <>
            Atletas vinculados a times ou avaliações não podem ser excluídos.
            Para remover esses vínculos, exclua as partidas em{" "}
            <Link to="/partidas">Histórico de partidas</Link> e depois os times
            em <Link to="/times">Times salvos</Link>. Excluir somente a partida
            preserva os times e os atletas.
          </>
        )}
      </p>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="actions">
        <button
          ref={cancel}
          className="button secondary"
          onClick={onCancel}
          disabled={busy}
        >
          Cancelar
        </button>
        <button className="button danger" onClick={onConfirm} disabled={busy}>
          {busy ? "Excluindo…" : "Confirmar exclusão"}
        </button>
      </div>
    </dialog>
  );
}
