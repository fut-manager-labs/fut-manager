import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Pencil } from "lucide-react";
import { ErrorMessage, PageHeader, ResourceState } from "./Shared.jsx";
import { useResource } from "../hooks/useResource.js";
import { porPosicao } from "../services/posicoes.js";

function hoje() {
  const data = new Date();
  return [
    data.getFullYear(),
    String(data.getMonth() + 1).padStart(2, "0"),
    String(data.getDate()).padStart(2, "0"),
  ].join("-");
}

function inicial(time, partida) {
  const registros = partida?.participantes?.filter(
    (p) => p.time_id === time.id,
  );
  const placar = partida?.times.find((t) => t.id === time.id);
  const semAutor =
    (placar?.gols ?? 0) -
    (registros ?? []).reduce((total, p) => total + p.gols, 0);
  const atletas = porPosicao(time.atletas).map((a) => {
    const registro = registros?.find((p) => p.atleta_id === a.id);
    const nota = partida?.avaliacoes?.find((p) => p.atleta_id === a.id)?.nota;
    return {
      ...a,
      jogou: !placar || !registros || !!registro,
      gols: registro?.gols ?? 0,
      assistencias: registro?.assistencias ?? 0,
      nota: nota ?? "",
    };
  });
  return { atletas, semAutor };
}

function total(equipe, campo) {
  return equipe.atletas.reduce(
    (s, a) => s + (a.jogou ? Number(a[campo]) : 0),
    0,
  );
}
function placar(equipe) {
  return total(equipe, "gols") + Number(equipe.semAutor);
}

function Escalacao({ time, equipe, alterar }) {
  function mudar(id, campos) {
    alterar({
      ...equipe,
      atletas: equipe.atletas.map((a) =>
        a.id === id ? { ...a, ...campos } : a,
      ),
    });
  }
  return (
    <section className="match-lineup" aria-label={`Escalação de ${time.nome}`}>
      <div className="lineup-title">
        <div>
          <h3>
            {time.nome || "Time"} <small>#{time.id}</small>
          </h3>
          <span>{equipe.atletas.filter((a) => a.jogou).length} em campo</span>
        </div>
        <strong aria-label={`Placar de ${time.nome}`}>{placar(equipe)}</strong>
      </div>
      <div className="lineup-row lineup-head" aria-hidden="true">
        <span>Jogou</span>
        <span>Gols</span>
        <span title="Assistências">Assist.</span>
        <span>Nota</span>
      </div>
      {equipe.atletas.map((a) => (
        <div className={`lineup-row ${a.jogou ? "" : "absent"}`} key={a.id}>
          <label className="presence">
            <input
              type="checkbox"
              checked={a.jogou}
              aria-label={`${a.nome} jogou por ${time.nome}`}
              onChange={(e) => mudar(a.id, { jogou: e.target.checked })}
            />
            <span>
              {a.nome}
              <small>{a.posicao}</small>
            </span>
          </label>
          {["gols", "assistencias", "nota"].map((campo) => (
            <input
              key={campo}
              type="number"
              min="0"
              max={campo === "nota" ? 10 : 2147483647}
              step={campo === "nota" ? "0.1" : "1"}
              aria-label={`${{ gols: "Gols", assistencias: "Assistências", nota: "Nota" }[campo]} de ${a.nome} por ${time.nome}`}
              placeholder={campo === "nota" ? "—" : "0"}
              disabled={!a.jogou}
              value={a.jogou ? a[campo] : ""}
              onFocus={(e) => e.target.select()}
              onChange={(e) => mudar(a.id, { [campo]: e.target.value })}
            />
          ))}
        </div>
      ))}
      <label className="unassigned">
        Gols sem autor (inclui gols contra do adversário)
        <input
          aria-label={`Gols sem autor de ${time.nome}`}
          type="number"
          min="0"
          max="2147483647"
          step="1"
          placeholder="0"
          value={equipe.semAutor}
          onFocus={(e) => e.target.select()}
          onChange={(e) => alterar({ ...equipe, semAutor: e.target.value })}
        />
      </label>
    </section>
  );
}

export default function FormPartida({
  api,
  partida,
  iniciais,
  onSave,
  onCancel,
}) {
  const resource = useResource(api.times);
  const times = resource.data || [];
  const [ids, setIds] = useState(() =>
    partida ? partida.times.map((t) => t.id) : iniciais,
  );
  const [data, setData] = useState(partida?.data || hoje);
  const [vale, setVale] = useState(partida?.vale_pontos ?? true);
  const [fichas, setFichas] = useState({});
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const [revisar, setRevisar] = useState(false);
  const lock = useRef(false);
  const escolhidos = ids.map((id) => times.find((t) => t.id === id));
  const escalacoes = escolhidos.map(
    (t) => t && (fichas[t.id] ?? inicial(t, partida)),
  );
  const pronto =
    escolhidos.length === 2 && escolhidos.every(Boolean) && ids[0] !== ids[1];
  function montar() {
    const participantes = [];
    const usados = new Set();
    escalacoes.forEach((equipe, i) => {
      const presentes = equipe.atletas.filter((a) => a.jogou);
      if (!presentes.length)
        throw new Error("Marque pelo menos um atleta de cada time.");
      if (total(equipe, "assistencias") > placar(equipe))
        throw new Error("As assistências não podem superar os gols do time.");
      for (const atleta of presentes) {
        if (usados.has(atleta.id))
          throw new Error(
            `${atleta.nome} está nos dois times. Marque apenas o time em que jogou.`,
          );
        usados.add(atleta.id);
        const gols = Number(atleta.gols),
          assistencias = Number(atleta.assistencias);
        if (gols + assistencias > placar(equipe))
          throw new Error(
            `Confira as assistências de ${atleta.nome}. Um jogador não pode dar assistência para o próprio gol.`,
          );
        const nota = atleta.nota === "" ? null : Number(atleta.nota);
        const anterior =
          partida?.avaliacoes.find((p) => p.atleta_id === atleta.id)?.nota ??
          null;
        participantes.push({
          time_id: ids[i],
          atleta_id: atleta.id,
          gols,
          assistencias,
          ...(nota !== anterior ? { nota } : {}),
        });
      }
    });
    return {
      data,
      time1_id: ids[0],
      time2_id: ids[1],
      gols1: placar(escalacoes[0]),
      gols2: placar(escalacoes[1]),
      sem_autor1: Number(escalacoes[0].semAutor),
      sem_autor2: Number(escalacoes[1].semAutor),
      participantes,
      ...(!partida ? { vale_pontos: vale } : {}),
    };
  }

  async function enviar(e) {
    e.preventDefault();
    if (!pronto || lock.current) return;
    setErro("");
    try {
      const dados = montar();
      if (!revisar) {
        setRevisar(true);
        return;
      }
      lock.current = true;
      setBusy(true);
      const salvo = partida
        ? await api.corrigirPartida(partida.id, dados)
        : await api.registrarPartida(dados);
      onSave(salvo);
    } catch (err) {
      setErro(err.message);
      setRevisar(false);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="button ghost"
        autoFocus
        type="button"
        disabled={busy}
        onClick={onCancel}
      >
        <ArrowLeft size={16} /> Voltar ao histórico
      </button>
      <PageHeader
        eyebrow="RESULTADO DO JOGO"
        title={
          partida ? `Corrigir partida #${partida.id}` : "Registrar partida"
        }
      >
        Confira quem jogou e informe os gols e as assistências. O placar é
        calculado automaticamente.
      </PageHeader>
      <ResourceState {...resource} />
      {!resource.loading &&
        !resource.error &&
        (times.length < 2 ? (
          <section className="panel empty">
            <h2>Salve dois times primeiro</h2>
            <p>
              Faça o sorteio e confirme os times antes de registrar o resultado.
            </p>
            <Link className="button" to="/organizar">
              Organizar jogo
            </Link>
          </section>
        ) : (
          <form
            onSubmit={enviar}
            className="match-form"
            onChange={() => setErro("")}
          >
            <fieldset disabled={busy || revisar}>
              <div className="panel">
                <div className="match-fields">
                  <label>
                    Data da partida
                    <input
                      type="date"
                      required
                      value={data}
                      onChange={(e) => setData(e.target.value)}
                    />
                  </label>
                  {ids.map((id, i) => (
                    <label key={i}>
                      Time {i + 1}
                      <select
                        value={escolhidos[i] ? id : ""}
                        required
                        onChange={(e) =>
                          setIds(
                            ids.map((v, j) =>
                              i === j ? Number(e.target.value) : v,
                            ),
                          )
                        }
                      >
                        <option value="">Selecione um time</option>
                        {[...times].reverse().map((t) => (
                          <option
                            key={t.id}
                            value={t.id}
                            disabled={ids[1 - i] === t.id}
                          >
                            {t.nome || "Time"} · #{t.id}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {partida ? (
                  <p className="hint">
                    {vale
                      ? "Válida para a classificação"
                      : "Histórica · sem pontuação"}
                  </p>
                ) : (
                  <label className="counts-check">
                    <input
                      type="checkbox"
                      checked={vale}
                      onChange={(e) => setVale(e.target.checked)}
                    />
                    Vale pontos para a classificação
                  </label>
                )}
              </div>
              {pronto && (
                <>
                  <p className="lineup-help">
                    Desmarque quem faltou. A nota de desempenho é opcional, vai
                    de 0 a 10 e entra no cálculo do rating.{" "}
                    {partida &&
                      "Retirar um participante ou apagar sua nota remove a avaliação deste jogo."}
                  </p>
                  <div className="lineup-grid">
                    {escolhidos.map((t, i) => (
                      <Escalacao
                        key={t.id}
                        time={t}
                        equipe={escalacoes[i]}
                        alterar={(valor) =>
                          setFichas((prev) => ({ ...prev, [t.id]: valor }))
                        }
                      />
                    ))}
                  </div>
                </>
              )}
            </fieldset>
            <ErrorMessage>{erro}</ErrorMessage>
            <div className="panel result-actions">
              {pronto && (
                <div>
                  <strong>
                    {escolhidos[0].nome} {placar(escalacoes[0])} ×{" "}
                    {placar(escalacoes[1])} {escolhidos[1].nome}
                  </strong>
                  <p className="hint">
                    {escalacoes.reduce(
                      (s, t) => s + t.atletas.filter((a) => a.jogou).length,
                      0,
                    )}{" "}
                    participantes · {vale ? "Vale pontos" : "Sem pontuação"}
                  </p>
                  {revisar && (
                    <p role="status">Confira o resultado antes de salvar.</p>
                  )}
                </div>
              )}
              <div className="actions">
                {revisar && (
                  <button
                    type="button"
                    className="button secondary"
                    disabled={busy}
                    onClick={() => setRevisar(false)}
                  >
                    <Pencil size={16} />
                    Ajustar
                  </button>
                )}
                <button
                  type="submit"
                  className="button"
                  disabled={!pronto || busy}
                >
                  <Check size={17} />
                  {busy
                    ? "Salvando…"
                    : revisar
                      ? "Confirmar e salvar"
                      : "Conferir resultado"}
                </button>
              </div>
            </div>
          </form>
        ))}
    </>
  );
}
