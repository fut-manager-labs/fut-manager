import { porPosicao } from "../services/posicoes.js";
import { FiltroCategoria, RotuloCategoria } from "../components/Categoria.jsx";
import { filtrarAtletas } from "../services/filtroAtletas.js";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Search, ShieldCheck, Shuffle, Users, X } from "lucide-react";
import { api as defaultApi } from "../services/api.js";
import { useResource } from "../hooks/useResource.js";
import {
  ErrorMessage,
  nota,
  PageHeader,
  ResourceState,
  TeamCard,
} from "../components/Shared.jsx";

export default function OrganizarJogo({ api = defaultApi }) {
  const resource = useResource(api.atletas);
  const [selected, setSelected] = useState([]);
  const [names, setNames] = useState(["Time Verde", "Time Azul"]);
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("");
  const [preview, setPreview] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const resultRef = useRef(null);
  const atletas = resource.data || [];
  const visiveis = porPosicao(filtrarAtletas(atletas, search, categoria));
  const idsVisiveis = new Set(visiveis.map((a) => a.id));
  const marcados = selected.filter((id) => idsVisiveis.has(id)).length;
  const mensais = atletas.filter(
    (a) => a.categoria === "mensalista" && selected.includes(a.id),
  ).length;

  function selecionarVisiveis(marcar) {
    setSelected((current) =>
      marcar
        ? [...new Set([...current, ...idsVisiveis])]
        : current.filter((id) => !idsVisiveis.has(id)),
    );
    setError("");
  }
  const goalkeeper = (a) =>
    a.posicao?.trim().toLocaleLowerCase("pt-BR") === "goleiro";
  const keepers = atletas.filter(
    (a) => selected.includes(a.id) && goalkeeper(a),
  ).length;
  function toggle(id) {
    setSelected((current) =>
      current.includes(id) ? current.filter((i) => i !== id) : [...current, id],
    );
    setError("");
  }
  async function sortear() {
    if (lock.current) return;
    lock.current = true;
    setBusy("sortear");
    setError("");
    setPreview(null);
    try {
      const result = await api.sortear({ atleta_ids: selected, nomes: names });
      setPreview(result);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  async function confirmar() {
    if (lock.current || !preview || saved) return;
    lock.current = true;
    setBusy("salvar");
    setError("");
    try {
      const result = await api.confirmar(preview.times);
      setSaved(result);
      setPreview(null);
    } catch (err) {
      setError(
        `${err.message} Se a conexão caiu durante a confirmação, confira “Times salvos” antes de tentar novamente.`,
      );
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  const disabled = !!busy || !!preview || !!saved;
  return (
    <>
      <PageHeader eyebrow="BORA JOGAR" title="Organize o próximo jogo.">
        Você escolhe o elenco. A gente encontra o equilíbrio.
      </PageHeader>
      <div className="flow-steps" aria-label="Etapas do sorteio">
        <span className={!preview && !saved ? "current" : ""}>
          <Users size={17} />
          Selecionar participantes
        </span>
        <span className={preview ? "current" : ""}>
          <Shuffle size={17} />
          Conferir sorteio
        </span>
        <span className={saved ? "current" : ""}>
          <ShieldCheck size={17} />
          Confirmar e salvar
        </span>
      </div>
      <ResourceState {...resource} />
      <ErrorMessage>{error}</ErrorMessage>
      {saved ? (
        <section className="panel saved-state" role="status">
          <span className="saved-icon">
            <Check size={32} />
          </span>
          <h2>Times confirmados. Agora é com vocês!</h2>
          <p>As duas composições foram salvas, sem realizar outro sorteio.</p>
          <div className="teams-grid">
            {saved.map((t, i) => (
              <TeamCard key={t.id} team={t} index={i} />
            ))}
          </div>
          <div className="actions">
            <Link
              className="button"
              to={`/partidas?nova=1&time1=${saved[0].id}&time2=${saved[1].id}`}
            >
              Registrar partida
            </Link>
            <Link className="button secondary" to="/times">
              Ver times salvos
            </Link>
            <button
              className="button secondary"
              onClick={() => {
                setSaved(null);
                setSelected([]);
                setSearch("");
                setCategoria("");
                setError("");
              }}
            >
              Organizar outro jogo
            </button>
          </div>
        </section>
      ) : (
        !resource.loading &&
        !resource.error && (
          <>
            <div className="organize-grid">
              <section className="panel">
                <div className="section-heading">
                  <h2>Quem vai jogar?</h2>
                  <span className="badge">{selected.length} selecionados</span>
                </div>
                <FiltroCategoria
                  atletas={atletas}
                  valor={categoria}
                  selecionar={setCategoria}
                />
                <div className="filters">
                  <label className="search">
                    <Search size={18} />
                    <input
                      aria-label="Pesquisar participantes"
                      placeholder="Encontre um atleta…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                </div>
                <fieldset disabled={disabled} className="player-selection">
                  <legend className="sr-only">Participantes do jogo</legend>
                  <label className="select-all">
                    <input
                      type="checkbox"
                      disabled={!visiveis.length}
                      checked={
                        visiveis.length > 0 && marcados === visiveis.length
                      }
                      ref={(node) => {
                        if (node)
                          node.indeterminate =
                            marcados > 0 && marcados < visiveis.length;
                      }}
                      onChange={(e) => selecionarVisiveis(e.target.checked)}
                    />
                    Selecionar todos
                    {categoria || search.trim() ? " os filtrados" : ""}
                    <span>
                      {marcados} de {visiveis.length}
                    </span>
                  </label>
                  {!visiveis.length && atletas.length > 0 && (
                    <p className="hint" role="status">
                      Nenhum atleta encontrado. Tente outro nome ou categoria.
                    </p>
                  )}
                  {visiveis.map((a) => (
                    <label
                      className={`select-player ${a.categoria === "mensalista" ? "monthly" : "occasional"} ${selected.includes(a.id) ? "selected" : ""}`}
                      key={a.id}
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(a.id)}
                        onChange={() => toggle(a.id)}
                      />
                      <span className="avatar">{a.nome.slice(0, 2)}</span>
                      <span className="player-info">
                        <strong>{a.nome}</strong>
                        <small>
                          {a.posicao} · <RotuloCategoria atleta={a} />
                        </small>
                      </span>
                      <span className="rating">{nota(a.rating)}</span>
                    </label>
                  ))}
                </fieldset>
                {atletas.length === 0 && (
                  <div className="empty">
                    <p>Cadastre os atletas antes de organizar o jogo.</p>
                    <Link to="/atletas" className="text-link">
                      Cadastrar atletas
                    </Link>
                  </div>
                )}
              </section>
              <aside className="panel game-settings">
                <span className="eyebrow">PREPARE O CONFRONTO</span>
                <h2>Dois lados. Um bom jogo.</h2>
                <fieldset disabled={disabled}>
                  {names.map((name, i) => (
                    <label key={i}>
                      Nome do time {i + 1}
                      <input
                        value={name}
                        maxLength={100}
                        onChange={(e) =>
                          setNames((current) =>
                            current.map((n, index) =>
                              i === index ? e.target.value : n,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                </fieldset>
                <div className="selection-summary">
                  <p>
                    <Users size={18} />
                    Participantes<strong>{selected.length}</strong>
                  </p>
                  <p className="membership-summary">
                    Mensalistas<strong>{mensais}</strong>
                  </p>
                  <p className="membership-summary">
                    Avulsos<strong>{selected.length - mensais}</strong>
                  </p>
                  <p>
                    <ShieldCheck size={18} />
                    Goleiros<strong>{keepers}</strong>
                  </p>
                </div>
                <p className="hint">
                  Selecione pelo menos dois goleiros. Cada time terá um, com
                  diferença máxima de um jogador.
                </p>
                <button
                  className="button full"
                  disabled={
                    disabled ||
                    selected.length < 2 ||
                    keepers < 2 ||
                    names.some((n) => !n.trim())
                  }
                  onClick={sortear}
                >
                  <Shuffle size={18} />
                  {busy === "sortear" ? "Sorteando…" : "Sortear times"}
                </button>
                <p className="privacy-note">
                  O sorteio é uma prévia. Você confirma antes de salvar.
                </p>
              </aside>
            </div>
            {preview && (
              <section
                className="preview-section"
                ref={resultRef}
                tabIndex={-1}
                aria-label="Prévia do sorteio"
              >
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">CONFIRA ANTES DE CONFIRMAR</p>
                    <h2>O equilíbrio está em campo.</h2>
                  </div>
                  <span className="difference">
                    Diferença de ratings{" "}
                    <strong>{nota(preview.diferenca)}</strong>
                  </span>
                </div>
                <div className="teams-grid">
                  {preview.times.map((t, i) => (
                    <TeamCard key={i} team={t} index={i} preview />
                  ))}
                </div>
                <div className="confirmation-bar">
                  <div>
                    <strong>Gostou da divisão?</strong>
                    <p>Somente a confirmação registra estes times no banco.</p>
                  </div>
                  <div className="actions">
                    <button
                      className="button ghost"
                      disabled={!!busy}
                      onClick={() => {
                        setPreview(null);
                        setError("");
                      }}
                    >
                      <X size={16} />
                      Descartar
                    </button>
                    <button
                      className="button secondary"
                      disabled={!!busy}
                      onClick={sortear}
                    >
                      <Shuffle size={16} />
                      Sortear novamente
                    </button>
                    <button
                      className="button"
                      disabled={!!busy}
                      onClick={confirmar}
                    >
                      <Check size={18} />
                      {busy === "salvar"
                        ? "Salvando…"
                        : "Confirmar e salvar times"}
                    </button>
                  </div>
                </div>
              </section>
            )}
          </>
        )
      )}
    </>
  );
}
