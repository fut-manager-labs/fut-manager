import { useCallback } from "react";
import { Link } from "react-router-dom";
import { Shuffle, Users, Shield } from "lucide-react";
import Football from "../components/Football.jsx";
import { api as defaultApi } from "../services/api.js";
import { useResource } from "../hooks/useResource.js";
import { PageHeader, ResourceState } from "../components/Shared.jsx";

export default function Inicio({ api = defaultApi, editar = true }) {
  const carregar = useCallback(
    () => Promise.all([api.atletas(), api.times()]),
    [api],
  );
  const resource = useResource(carregar);
  const [atletas, times] = resource.data || [[], []];
  return (
    <>
      <PageHeader
        eyebrow="BEM-VINDO AO FUT MANAGER"
        title="Seu futebol, bem organizado."
      >
        Tudo pronto para tirar o próximo jogo do papel.
      </PageHeader>
      <section className="hero">
        <div>
          <span className="hero-label">O PRÓXIMO JOGO COMEÇA AQUI</span>
          <h2>
            Bons amigos.
            <br />
            Times equilibrados.
            <br />
            <span>Uma boa pelada.</span>
          </h2>
          {editar ? (
            <>
              <p>
                Escolha quem vai jogar, confira o sorteio e salve os times
                quando estiver tudo certo.
              </p>
              <Link className="button light" to="/organizar">
                <Shuffle size={18} />
                Organizar meu jogo
              </Link>
            </>
          ) : (
            <>
              <p>
                Confira o elenco e acompanhe os últimos resultados do seu grupo.
              </p>
              <Link className="button light" to="/partidas">
                Ver histórico
              </Link>
            </>
          )}
        </div>
        <div className="pitch" aria-hidden="true">
          <div className="pitch-center" />
          <div className="pitch-goal left" />
          <div className="pitch-goal right" />
          <Football className="pitch-ball" size={54} />
        </div>
      </section>
      <ResourceState {...resource} />
      <div className="stats-grid">
        <article className="stat-card">
          <Users />
          <span>Atletas cadastrados</span>
          <strong>{resource.data ? atletas.length : "—"}</strong>
          <Link to="/atletas">
            {editar ? "Gerenciar elenco" : "Ver elenco"}
          </Link>
        </article>
        <article className="stat-card">
          <Shield />
          <span>Times salvos</span>
          <strong>{resource.data ? times.length : "—"}</strong>
          <Link to="/times">Conferir os times</Link>
        </article>
        {editar ? (
          <article className="stat-card accent">
            <Shuffle />
            <span>O controle é seu</span>
            <h3>Sorteie. Confira. Confirme.</h3>
            <p>Nenhum time é salvo antes da sua confirmação.</p>
          </article>
        ) : (
          <article className="stat-card accent">
            <Shield />
            <span>Seu acesso</span>
            <h3>Consulta</h3>
            <Link to="/partidas">Histórico de partidas</Link>
          </article>
        )}
      </div>
      {editar && (
        <section className="getting-started">
          <h2>Do elenco ao apito inicial</h2>
          <div className="steps-grid">
            <div>
              <Users size={22} />
              <h3>Monte seu elenco</h3>
              <p>Cadastre os atletas com posição e nota inicial.</p>
            </div>
            <div>
              <Shuffle size={22} />
              <h3>Encontre o equilíbrio</h3>
              <p>Selecione os participantes e confira a divisão por rating.</p>
            </div>
            <div>
              <Shield size={22} />
              <h3>Confirme os times</h3>
              <p>Salve a composição escolhida para o seu próximo jogo.</p>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
