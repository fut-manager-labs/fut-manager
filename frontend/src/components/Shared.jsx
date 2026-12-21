import { porPosicao } from "../services/posicoes.js";
import { AlertCircle, RotateCcw, Shield, Users } from "lucide-react";

export const nota = (value) => (value == null ? "—" : Number(value).toFixed(1));
export function ErrorMessage({ children }) {
  return children ? (
    <div className="notice error" role="alert">
      <AlertCircle size={20} />
      <span>{children}</span>
    </div>
  ) : null;
}
export function ResourceState({ loading, error, reload }) {
  if (loading)
    return (
      <p className="loading" role="status">
        Carregando dados…
      </p>
    );
  if (error)
    return (
      <>
        <ErrorMessage>{error}</ErrorMessage>
        <button className="button secondary" onClick={reload}>
          <RotateCcw size={16} />
          Tentar novamente
        </button>
      </>
    );
  return null;
}
export function PageHeader({ eyebrow, title, children, action }) {
  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="subtitle">{children}</p>
      </div>
      {action}
    </header>
  );
}
export function TeamCard({ team, index = 0, preview = false, participantes }) {
  const atletas = porPosicao(team.atletas);
  return (
    <article className={`team-card team-${index % 2}`}>
      <div className="team-heading">
        <span className="team-icon">
          <Shield size={25} />
        </span>
        <div>
          <span className="eyebrow">
            {preview ? "PRÉVIA DO TIME" : `TIME #${team.id}`}
          </span>
          <h3>{team.nome || "Sem nome"}</h3>
        </div>
        <span className="count">
          <Users size={14} />
          {team.atletas.length}
        </span>
      </div>
      <ul className="team-members">
        {atletas.map((a) => (
          <li key={a.id}>
            <span className="avatar small">{a.nome.slice(0, 2)}</span>
            <span className="team-player-info">
              <strong>{a.nome}</strong>
              <small>{a.posicao || "Sem posição selecionada"}</small>
            </span>
            {participantes ? (
              <ResumoJogo
                dados={participantes.find((p) => p.atleta_id === a.id)}
              />
            ) : (
              <span className="rating player-score">
                {a.rating == null && preview
                  ? "Ref. 5.0"
                  : "Nota " + nota(a.rating)}
              </span>
            )}
          </li>
        ))}
      </ul>
      {preview && (
        <>
          <div className="team-stats">
            <div>
              <span>Rating total</span>
              <strong>{nota(team.rating_total)}</strong>
            </div>
            <div>
              <span>Média do time</span>
              <strong>{nota(team.rating_medio)}</strong>
            </div>
          </div>
          {team.sem_rating.length > 0 && (
            <p className="fallback-note">
              Referência 5,0 para atletas sem rating:{" "}
              {team.sem_rating.join(", ")}.
            </p>
          )}
        </>
      )}
    </article>
  );
}

function ResumoJogo({ dados }) {
  if (!dados) return null;
  return (
    <span className="game-totals">
      <span>
        {dados.gols} {dados.gols === 1 ? "gol" : "gols"}
      </span>
      <span>
        {dados.assistencias}{" "}
        {dados.assistencias === 1 ? "assistência" : "assistências"}
      </span>
    </span>
  );
}
