import { useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Search, Trophy } from "lucide-react";
import { PageHeader, ResourceState } from "../components/Shared.jsx";
import { useResource } from "../hooks/useResource.js";
import { filtrarAtletas } from "../services/filtroAtletas.js";

export default function Artilharia({ api, grupo, editar }) {
  const resource = useResource(api.artilharia);
  const [busca, setBusca] = useState("");
  const atletas = resource.data || [];
  const visiveis = filtrarAtletas(atletas, busca);
  const lideres = atletas.filter((a) => a.colocacao === 1 && a.gols > 0);
  const semJogos = atletas.every((a) => !a.jogos);
  return (
    <>
      <PageHeader
        eyebrow={grupo.nome}
        title="Artilharia"
        action={
          <button
            className="button secondary"
            onClick={resource.reload}
            disabled={resource.loading}
          >
            <RefreshCw size={16} /> Atualizar
          </button>
        }
      >
        Quem marca mais gols fica à frente. Em caso de empate, vence quem tem
        mais vitórias.
      </PageHeader>
      <ResourceState {...resource} />
      {!resource.error && !resource.loading && (
        <>
          <section
            className="scorer-banner"
            aria-label="Liderança da artilharia"
          >
            <Trophy size={34} aria-hidden="true" />
            {lideres.length ? (
              <>
                <div>
                  <p>
                    {lideres.length === 1
                      ? "Líder da artilharia"
                      : "Liderança compartilhada"}
                  </p>
                  <h2>{lideres.map((a) => a.nome).join(" · ")}</h2>
                </div>
                <div className="scorer-highlight">
                  <strong>{lideres[0].gols}</strong>
                  {lideres[0].gols === 1 ? "gol" : "gols"}
                  {lideres.length > 1 && " por atleta"}
                </div>
              </>
            ) : (
              <div>
                <h2>
                  {semJogos
                    ? "Aguardando a primeira partida válida"
                    : "Ainda não há gols atribuídos a atletas"}
                </h2>
                <Link to="/partidas">
                  {editar
                    ? "Registrar ou conferir partidas"
                    : "Ver histórico de partidas"}
                </Link>
              </div>
            )}
          </section>
          <section className="panel scorers-panel">
            <div className="scorers-tools">
              <h2>
                Classificação <span className="badge">{visiveis.length}</span>
              </h2>
              <label className="search">
                <Search size={17} />
                <input
                  type="search"
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                  aria-label="Pesquisar na artilharia"
                  placeholder="Pesquisar por nome…"
                />
              </label>
            </div>
            {visiveis.length ? (
              <div className="table-wrap">
                <table
                  className="scorers-table"
                  aria-label="Artilharia por gols e vitórias"
                >
                  <thead>
                    <tr>
                      <th scope="col" aria-label="Colocação">
                        Pos.
                      </th>
                      <th scope="col">Atleta</th>
                      <th scope="col" aria-sort="descending">
                        Gols
                      </th>
                      <th scope="col">Jogos</th>
                      <th scope="col">Vitórias</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((a) => (
                      <tr
                        key={a.atleta_id}
                        className={a.jogos ? "" : "unranked"}
                      >
                        <td>
                          <span
                            className="scorer-place"
                            data-place={a.colocacao}
                          >
                            {a.colocacao ? a.colocacao + "º" : "—"}
                          </span>
                        </td>
                        <th scope="row">
                          <strong>{a.nome}</strong>
                          <small>#{a.atleta_id}</small>
                        </th>
                        <td>
                          <strong className="scorer-goals">{a.gols}</strong>
                        </td>
                        <td>{a.jogos}</td>
                        <td>{a.vitorias}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p role="status">
                {atletas.length
                  ? "Nenhum atleta encontrado para essa busca."
                  : "O grupo ainda não tem atletas cadastrados."}
              </p>
            )}
            <p className="table-note">
              Só entram os jogos válidos em que o atleta participou. Empates em
              gols e vitórias dividem a colocação. O traço indica que o atleta
              ainda não jogou.
            </p>
          </section>
        </>
      )}
    </>
  );
}
