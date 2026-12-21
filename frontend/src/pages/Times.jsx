import { Link } from "react-router-dom";
import { useRef, useState } from "react";
import { Shuffle, Shield, Trash2 } from "lucide-react";
import { api as defaultApi } from "../services/api.js";
import { useResource } from "../hooks/useResource.js";
import { PageHeader, ResourceState, TeamCard } from "../components/Shared.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

export default function Times({
  api = defaultApi,
  editar = true,
  admin = true,
}) {
  const resource = useResource(api.times);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const lock = useRef(false);
  async function excluir() {
    if (lock.current || !deleting) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.excluirTime(deleting.id);
      setSuccess(
        `Time ${deleting.nome || `#${deleting.id}`} excluído. Os atletas foram preservados.`,
      );
      setDeleting(null);
      resource.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        eyebrow="COMPOSIÇÕES CONFIRMADAS"
        title="Times salvos"
        action={
          editar && (
            <Link className="button" to="/organizar">
              <Shuffle size={18} />
              Organizar jogo
            </Link>
          )
        }
      >
        Os times que você conferiu e escolheu registrar.
      </PageHeader>
      {admin && (
        <p className="hint">
          Para excluir um time ligado a jogos anteriores, remova primeiro as
          partidas no <Link to="/partidas">histórico de partidas</Link>. Excluir
          o time remove seus vínculos com atletas, preservando os cadastros dos
          jogadores.
        </p>
      )}
      {success && (
        <div role="status" className="notice success">
          {success}
        </div>
      )}
      <ResourceState {...resource} />
      {!resource.loading &&
        !resource.error &&
        (resource.data?.length ? (
          <div className="teams-grid">
            {resource.data.map((team, index) => (
              <div key={team.id}>
                <TeamCard team={team} index={index} />
                {admin && (
                  <div className="team-actions">
                    <button
                      className="button secondary danger-text"
                      disabled={busy}
                      onClick={() => {
                        setDeleting(team);
                        setError("");
                      }}
                      aria-label={`Excluir time ${team.nome || `#${team.id}`}`}
                    >
                      <Trash2 size={16} />
                      Excluir time
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="panel empty">
            <Shield size={36} />
            <h2>O próximo time pode ser o seu.</h2>
            {editar ? (
              <>
                <p>Faça um sorteio e confirme a composição para vê-la aqui.</p>
                <Link className="button" to="/organizar">
                  Organizar primeiro jogo
                </Link>
              </>
            ) : (
              <p>Nenhum time salvo neste grupo.</p>
            )}
          </div>
        ))}
      {deleting && (
        <ConfirmDialog
          title="Excluir time?"
          description={
            <>
              Excluir o time{" "}
              <strong>{deleting.nome || `#${deleting.id}`}</strong> (#
              {deleting.id}) e seus vínculos com os integrantes? Esta ação não
              pode ser desfeita.
            </>
          }
          hint={
            <>
              Os atletas serão preservados. Se o time estiver vinculado a alguma
              partida, a exclusão será bloqueada. Remova primeiro as partidas no{" "}
              <Link to="/partidas">histórico</Link>.
            </>
          }
          busy={busy}
          error={error}
          onCancel={() => {
            if (!lock.current) setDeleting(null);
          }}
          onConfirm={excluir}
        />
      )}
    </>
  );
}
