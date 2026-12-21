import { porPosicao } from "../services/posicoes.js";
import {
  CampoCategoria,
  FiltroCategoria,
  RotuloCategoria,
} from "../components/Categoria.jsx";
import { filtrarAtletas } from "../services/filtroAtletas.js";
import GroupDialog from "../components/GroupDialog.jsx";
import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { UserPlus, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { api as defaultApi } from "../services/api.js";
import { useResource } from "../hooks/useResource.js";
import {
  ErrorMessage,
  nota,
  PageHeader,
  ResourceState,
} from "../components/Shared.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

export default function Atletas({
  api = defaultApi,
  destinos = [],
  editar = true,
  admin = true,
}) {
  const carregar = useCallback(
    () => Promise.all([api.atletas(), api.posicoes(), api.funcoes()]),
    [api],
  );
  const resource = useResource(carregar);
  const [atletas, posicoes, funcoes] = resource.data || [[], [], []];
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("");
  const [position, setPosition] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [linking, setLinking] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [success, setSuccess] = useState("");

  function abrirFormulario(atleta = null) {
    if (lock.current) return;
    setEditing(atleta);
    setFormOpen(true);
    setError("");
    setSuccess("");
  }
  async function salvar(event) {
    event.preventDefault();
    if (lock.current) return;
    const values = new FormData(event.currentTarget);
    const nome = String(values.get("nome")).trim();
    if (!nome) {
      setError("Informe o nome do atleta.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (editing) {
        await api.editar(editing.id, {
          nome,
          categoria: values.get("categoria"),
          ...(values.get("posicao") !== ""
            ? { posicao_id: Number(values.get("posicao")) }
            : {}),
          funcao_id: values.get("funcao") ? Number(values.get("funcao")) : null,
        });
      } else {
        await api.cadastrar({
          nome,
          categoria: values.get("categoria"),
          posicao_id: Number(values.get("posicao")),
          rating_inicial: Number(values.get("nota")),
        });
      }
      setFormOpen(false);
      setSuccess(
        editing
          ? "Atleta atualizado com sucesso."
          : "Atleta cadastrado com sucesso.",
      );
      setEditing(null);
      resource.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function vincular(data) {
    const destino = destinos.find((g) => g.id === Number(data.get("destino")));
    await api.vincular(linking.id, {
      grupo_destino_id: destino.id,
      rating_inicial: Number(data.get("nota")),
      categoria: data.get("categoria"),
    });
    setSuccess(`${linking.nome} também faz parte de ${destino.nome}.`);
  }
  async function excluir() {
    if (lock.current || !deleting) return;
    lock.current = true;
    setBusy(true);
    setDeleteError("");
    setSuccess("");
    try {
      await api.excluir(deleting.id);
      if (editing?.id === deleting.id) {
        setFormOpen(false);
        setEditing(null);
      }
      setSuccess(`Atleta ${deleting.nome} excluído com sucesso.`);
      setDeleting(null);
      resource.reload();
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const filtered = porPosicao(
    filtrarAtletas(atletas, search, categoria, position),
  );
  return (
    <>
      <PageHeader eyebrow="SEU ELENCO" title="Quem entra em campo?">
        {editar
          ? "Cadastre, edite e organize os jogadores do próximo jogo."
          : "Consulte os atletas deste grupo."}
      </PageHeader>
      {success && (
        <div role="status" className="notice success">
          {success}
        </div>
      )}
      <ResourceState {...resource} />
      {!resource.loading && !resource.error && (
        <section className="panel">
          <div className="section-heading">
            <h2>
              Atletas cadastrados{" "}
              <span className="badge">{filtered.length}</span>
            </h2>
            {editar && (
              <Link className="text-link" to="/organizar">
                Organizar jogo
              </Link>
            )}
          </div>
          <FiltroCategoria
            atletas={atletas}
            valor={categoria}
            selecionar={setCategoria}
          />
          <div className="filters athlete-toolbar">
            <label className="search">
              <Search size={18} />
              <input
                aria-label="Pesquisar atletas"
                placeholder="Pesquisar por nome…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select
              aria-label="Filtrar por posição"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
            >
              <option value="">Todas as posições</option>
              {posicoes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
            {editar && (
              <button
                className="button"
                disabled={busy}
                onClick={() => abrirFormulario()}
              >
                <Plus size={18} />
                Cadastrar atleta
              </button>
            )}
          </div>
          {formOpen && (
            <section
              className="athlete-form"
              aria-labelledby="athlete-form-title"
            >
              <h2 id="athlete-form-title">
                {editing ? `Editar atleta: ${editing.nome}` : "Novo atleta"}
              </h2>
              <p className="hint">
                {editing
                  ? "A mudança de posição registra a anterior. O rating e a nota inicial são preservados."
                  : "A nota inicial será o ponto de partida do rating geral."}
              </p>
              <form key={editing?.id ?? "novo"} onSubmit={salvar}>
                <fieldset disabled={busy} className="form-grid">
                  <label>
                    Nome
                    <input
                      name="nome"
                      autoFocus
                      required
                      maxLength={100}
                      defaultValue={editing?.nome || ""}
                      placeholder="Nome do jogador"
                    />
                  </label>
                  <label>
                    Posição
                    <select
                      name="posicao"
                      required={!editing}
                      defaultValue={editing?.posicao_id ?? ""}
                    >
                      <option value="">
                        {editing ? "Manter posição atual" : "Selecione"}
                      </option>
                      {posicoes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  {editing ? (
                    <label>
                      Função
                      <select
                        name="funcao"
                        defaultValue={editing.funcao_id ?? ""}
                      >
                        <option value="">Sem função</option>
                        {funcoes.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.nome}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label>
                      Nota inicial (0 a 10)
                      <input
                        name="nota"
                        type="number"
                        min="0"
                        max="10"
                        step="0.1"
                        required
                        placeholder="Ex.: 7,5"
                      />
                    </label>
                  )}
                  <CampoCategoria
                    valor={editing?.categoria ?? (categoria || "avulso")}
                  />
                  <div className="form-actions">
                    <button className="button" type="submit">
                      {busy
                        ? "Salvando…"
                        : editing
                          ? "Salvar alterações"
                          : "Salvar atleta"}
                    </button>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => {
                        setFormOpen(false);
                        setEditing(null);
                        setError("");
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </fieldset>
              </form>
              <ErrorMessage>{error}</ErrorMessage>
            </section>
          )}
          {filtered.length === 0 ? (
            <div className="empty">
              <Users size={36} />
              <h3>
                {atletas.length
                  ? "Nenhum atleta encontrado"
                  : "Seu elenco começa aqui"}
              </h3>
              <p>
                {atletas.length
                  ? "Tente outro nome, categoria ou posição."
                  : editar
                    ? "Cadastre os primeiros atletas para organizar o jogo."
                    : "Nenhum atleta cadastrado."}
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Atleta</th>
                    <th>Posição</th>
                    <th>Nota inicial</th>
                    <th>Rating geral</th>
                    {editar && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((a) => (
                    <tr
                      key={a.id}
                      className={
                        a.categoria === "mensalista" ? "monthly" : "occasional"
                      }
                    >
                      <td>
                        <div className="player-name">
                          <span className="avatar">{a.nome.slice(0, 2)}</span>
                          <div>
                            <strong>{a.nome}</strong>
                            <small>
                              <RotuloCategoria atleta={a} /> · #{a.id}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="position-tag">{a.posicao}</span>
                      </td>
                      <td>{nota(a.rating_inicial)}</td>
                      <td>
                        <span className="rating">{nota(a.rating)}</span>
                      </td>
                      {editar && (
                        <td>
                          <div className="row-actions">
                            {destinos.length > 0 && (
                              <button
                                className="icon-button"
                                aria-label={`Vincular ${a.nome} a outro grupo`}
                                title="Vincular a outro grupo"
                                disabled={busy}
                                onClick={() => {
                                  setSuccess("");
                                  setLinking(a);
                                }}
                              >
                                <UserPlus size={17} />
                              </button>
                            )}
                            <button
                              className="icon-button"
                              aria-label={`Editar ${a.nome}`}
                              title="Editar atleta"
                              disabled={busy}
                              onClick={() => abrirFormulario(a)}
                            >
                              <Pencil size={17} />
                            </button>
                            {admin && (
                              <button
                                className="icon-button danger-text"
                                aria-label={`Excluir ${a.nome}`}
                                title="Excluir atleta"
                                disabled={busy}
                                onClick={() => {
                                  setDeleting(a);
                                  setDeleteError("");
                                }}
                              >
                                <Trash2 size={17} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="table-note">
            {editar &&
              destinos.length > 0 &&
              "Use o ícone de pessoa com + para vincular um atleta a outro grupo. "}
            O rating geral combina a nota inicial com as avaliações nas
            partidas.
          </p>
        </section>
      )}
      {linking && (
        <GroupDialog
          title={`Vincular ${linking.nome} a outro grupo`}
          action="Vincular atleta"
          onCancel={() => setLinking(null)}
          onSave={vincular}
        >
          <p className="hint">
            O atleta permanece neste elenco. No outro grupo, começa na mesma
            posição, com rating e histórico independentes.
          </p>
          <label>
            Grupo de destino
            <select name="destino" required defaultValue="">
              <option value="">Selecione o grupo</option>
              {destinos.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          </label>
          <CampoCategoria />
          <label>
            Nota inicial no grupo (0 a 10)
            <input
              name="nota"
              type="number"
              required
              min="0"
              max="10"
              step="0.1"
              defaultValue={linking.rating_inicial ?? ""}
            />
          </label>
        </GroupDialog>
      )}
      {deleting && (
        <ConfirmDialog
          athlete={deleting}
          busy={busy}
          error={deleteError}
          onCancel={() => {
            if (!lock.current) {
              setDeleting(null);
              setDeleteError("");
            }
          }}
          onConfirm={excluir}
        />
      )}
    </>
  );
}
