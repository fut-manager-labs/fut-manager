import FormPartida from "../components/FormPartida.jsx";
import { useCallback, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, Trash2, Pencil, Plus } from "lucide-react";
import { api as defaultApi } from "../services/api.js";
import { useResource } from "../hooks/useResource.js";
import {
  nota,
  PageHeader,
  ResourceState,
  TeamCard,
} from "../components/Shared.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

export function dataPartida(value) {
  if (!value) return "Data não informada";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
function Participantes({ id, api, participantes }) {
  const carregar = useCallback(() => api.timesDaPartida(id), [id, api]);
  const resource = useResource(carregar);
  return (
    <>
      <ResourceState {...resource} />
      {!resource.loading && !resource.error && (
        <div className="teams-grid">
          {resource.data.map((team, index) => (
            <TeamCard
              key={team.id}
              team={team}
              index={index}
              participantes={participantes}
            />
          ))}
        </div>
      )}
    </>
  );
}
export default function Partidas({
  api = defaultApi,
  admin = true,
  editar = true,
}) {
  const resource = useResource(api.partidas);
  const [params, setParams] = useSearchParams();
  const [editando, setEditando] = useState(null);
  const nova = params.has("nova");
  function fecharForm() {
    setEditando(null);
    if (nova) setParams({}, { replace: true });
  }
  function salvo(jogo) {
    setSuccess(editando ? "Partida corrigida." : "Partida registrada.");
    setExpanded(jogo.id);
    fecharForm();
    resource.reload();
  }
  const [expanded, setExpanded] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const lock = useRef(false);
  const partidas = [...(resource.data || [])].sort(
    (a, b) => (b.data || "").localeCompare(a.data || "") || b.id - a.id,
  );
  async function excluir() {
    if (lock.current || !deleting) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.excluirPartida(deleting.id);
      setSuccess(
        `Partida #${deleting.id} excluída. As avaliações foram removidas e os ratings recalculados. Times e atletas foram preservados.`,
      );
      if (expanded === deleting.id) setExpanded(null);
      setDeleting(null);
      resource.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (editar && (nova || editando))
    return (
      <FormPartida
        api={api}
        partida={editando}
        iniciais={[Number(params.get("time1")), Number(params.get("time2"))]}
        onCancel={fecharForm}
        onSave={salvo}
      />
    );
  return (
    <>
      <PageHeader
        eyebrow="JOGOS ANTERIORES"
        title="Histórico de partidas"
        action={
          editar && (
            <button
              className="button"
              onClick={() => {
                setSuccess("");
                setParams({ nova: "1" }, { replace: true });
              }}
            >
              <Plus size={18} />
              Registrar partida
            </button>
          )
        }
      >
        Consulte os placares, participantes e avaliações dos jogos registrados.
      </PageHeader>
      {admin && (
        <div className="notice history-help">
          <CalendarDays size={21} />
          <div>
            <strong>Precisa excluir um atleta antigo?</strong>
            <p>
              Exclua as partidas vinculadas, depois os respectivos{" "}
              <Link to="/times">times salvos</Link> e, por último, o{" "}
              <Link to="/atletas">atleta</Link>. Uma partida excluída não remove
              times nem jogadores.
            </p>
          </div>
        </div>
      )}
      {success && (
        <div role="status" className="notice success">
          {success}
        </div>
      )}
      <ResourceState {...resource} />
      {!resource.loading &&
        !resource.error &&
        (partidas.length === 0 ? (
          <section className="panel empty">
            <CalendarDays size={36} />
            <h2>Nenhuma partida registrada</h2>
            <p>Os resultados do grupo aparecerão aqui.</p>
          </section>
        ) : (
          <div className="match-list">
            {partidas.map((partida) => (
              <article className="panel match-card" key={partida.id}>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">PARTIDA #{partida.id}</span>
                    <h2>
                      <time dateTime={partida.data || undefined}>
                        {dataPartida(partida.data)}
                      </time>
                    </h2>
                    {partida.vale_pontos === false && (
                      <span className="position-tag">
                        Histórica · sem pontuação
                      </span>
                    )}
                  </div>
                  <div className="row-actions">
                    {editar && (
                      <button
                        className="icon-button"
                        title="Corrigir partida"
                        aria-label={`Corrigir partida #${partida.id}`}
                        onClick={() => {
                          setSuccess("");
                          setEditando(partida);
                        }}
                      >
                        <Pencil size={17} />
                      </button>
                    )}
                    {admin && (
                      <button
                        className="icon-button danger-text"
                        aria-label={`Excluir partida #${partida.id}`}
                        disabled={busy}
                        onClick={() => {
                          setDeleting(partida);
                          setError("");
                        }}
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className="match-score"
                  aria-label={`Placar da partida #${partida.id}`}
                >
                  {partida.times.map((time) => (
                    <div key={time.id}>
                      <span>{time.nome || `Time #${time.id}`}</span>
                      <strong>{time.gols ?? "—"}</strong>
                    </div>
                  ))}
                </div>
                <div className="match-toolbar">
                  <span className="muted">
                    {partida.avaliacoes.length} avaliações
                  </span>
                  <button
                    className="button secondary"
                    aria-expanded={expanded === partida.id}
                    aria-controls={`partida-${partida.id}`}
                    onClick={() =>
                      setExpanded((current) =>
                        current === partida.id ? null : partida.id,
                      )
                    }
                  >
                    {expanded === partida.id
                      ? "Ocultar detalhes"
                      : "Ver detalhes"}
                  </button>
                </div>
                {expanded === partida.id && (
                  <section
                    id={`partida-${partida.id}`}
                    className="match-details"
                    aria-label={`Detalhes da partida #${partida.id}`}
                  >
                    <h3>Times e participantes</h3>
                    <Participantes
                      api={api}
                      id={partida.id}
                      participantes={partida.participantes}
                    />
                    {partida.times.map((t) => {
                      const total =
                        t.gols -
                        (partida.participantes || [])
                          .filter((p) => p.time_id === t.id)
                          .reduce((s, p) => s + p.gols, 0);
                      return (
                        total > 0 && (
                          <p className="hint" key={t.id}>
                            {t.nome} · Gols sem autor registrado ({total})
                          </p>
                        )
                      );
                    })}
                    <h3>Avaliações registradas</h3>
                    {partida.avaliacoes.length ? (
                      <ul className="match-ratings">
                        {partida.avaliacoes.map((a, index) => (
                          <li key={`${a.atleta_id}-${index}`}>
                            <span>
                              {a.nome}{" "}
                              <small className="muted">#{a.atleta_id}</small>
                            </span>
                            <span className="rating">{nota(a.nota)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">
                        Esta partida não possui avaliações.
                      </p>
                    )}
                  </section>
                )}
              </article>
            ))}
          </div>
        ))}
      {deleting && (
        <ConfirmDialog
          title="Excluir partida?"
          description={
            <>
              Excluir a partida <strong>#{deleting.id}</strong>, de{" "}
              {dataPartida(deleting.data)}? Esta ação não pode ser desfeita.
            </>
          }
          hint="O placar, os gols, as assistências e as avaliações desta partida serão removidos. O rating dos atletas avaliados será recalculado com as partidas restantes e a nota inicial. Os times, seus integrantes e os atletas serão preservados."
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
