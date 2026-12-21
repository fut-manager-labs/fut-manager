import { useState } from "react";
import { UserPlus, Pencil, UserMinus } from "lucide-react";
import { PageHeader, ResourceState } from "../components/Shared.jsx";
import GroupDialog from "../components/GroupDialog.jsx";
import ConviteGrupo from "../components/ConviteGrupo.jsx";
import { useResource } from "../hooks/useResource.js";

const papeis = {
  consulta: "Consulta",
  organizador: "Organizador",
  administrador: "Administrador",
};
export default function Acessos({ api, conta, grupo }) {
  const resource = useResource(api.acessos);
  const [acao, setAcao] = useState(null);
  const [aviso, setAviso] = useState("");
  const alvo = acao?.pessoa;
  const remover = acao?.tipo === "remover";
  function abrir(tipo, pessoa) {
    setAviso("");
    setAcao({ tipo, pessoa });
  }
  async function salvar(data) {
    const papel = data.get("papel");
    if (remover) await api.remover(alvo.id);
    else if (alvo) await api.alterar(alvo.id, papel);
    else await api.adicionar({ email: data.get("email").trim(), papel });
    setAviso(
      remover
        ? "Acesso removido deste grupo."
        : alvo
          ? "Permissão atualizada."
          : "Acesso concedido.",
    );
    resource.reload();
  }
  return (
    <>
      <PageHeader
        eyebrow={grupo.nome}
        title="Acessos ao grupo"
        action={
          <button className="button" onClick={() => abrir("adicionar")}>
            <UserPlus size={18} />
            Adicionar pessoa
          </button>
        }
      >
        Gerencie quem pode consultar e organizar este futebol.
      </PageHeader>
      <div className="access-guide">
        <article>
          <strong>Consulta</strong>
          <p>Vê atletas, times e partidas.</p>
        </article>
        <article>
          <strong>Organizador</strong>
          <p>
            Também edita o elenco, sorteia times e registra jogos e avaliações.
          </p>
        </article>
        <article>
          <strong>Administrador</strong>
          <p>Também exclui registros, renomeia o grupo e gerencia acessos.</p>
        </article>
      </div>
      <ConviteGrupo api={api} grupo={grupo} />
      {aviso && (
        <div className="notice success" role="status">
          {aviso}
        </div>
      )}
      <ResourceState {...resource} />
      {!resource.loading && !resource.error && (
        <section className="panel">
          <h2>
            Pessoas com acesso{" "}
            <span className="badge">{resource.data.length}</span>
          </h2>
          <ul className="access-list">
            {resource.data.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>
                    {p.nome}
                    {p.id === conta.id ? " (você)" : ""}
                  </strong>
                  <small>{p.email}</small>
                </div>
                <span className="position-tag">{papeis[p.papel]}</span>
                <div className="row-actions">
                  {p.id !== conta.id && (
                    <>
                      <button
                        className="icon-button"
                        aria-label={`Editar acesso de ${p.nome}`}
                        title="Editar acesso"
                        onClick={() => abrir("editar", p)}
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        className="icon-button danger-text"
                        aria-label={`Remover acesso de ${p.nome}`}
                        title="Remover acesso"
                        onClick={() => abrir("remover", p)}
                      >
                        <UserMinus size={17} />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {acao && (
        <GroupDialog
          title={
            remover
              ? "Remover acesso?"
              : alvo
                ? "Editar acesso"
                : "Adicionar pessoa"
          }
          action={
            remover
              ? "Remover acesso"
              : alvo
                ? "Salvar permissão"
                : "Conceder acesso"
          }
          onCancel={() => setAcao(null)}
          onSave={salvar}
        >
          {alvo ? (
            <p>
              {alvo.nome} · {alvo.email}
            </p>
          ) : (
            <>
              <p className="hint">
                Use o e-mail de uma conta já cadastrada. Confira o endereço
                antes de conceder acesso.
              </p>
              <label>
                E-mail da conta
                <input name="email" type="email" required maxLength={254} />
              </label>
            </>
          )}
          {remover ? (
            <p>
              A pessoa perderá o acesso ao grupo {grupo.nome}. Os atletas e o
              histórico serão preservados. Se houver um convite ativo, revogue
              o link para impedir que ela volte a entrar por ele.
            </p>
          ) : (
            <label>
              Permissão
              <select name="papel" defaultValue={alvo?.papel || "consulta"}>
                {Object.entries(papeis).map(([valor, nome]) => (
                  <option key={valor} value={valor}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </GroupDialog>
      )}
    </>
  );
}
