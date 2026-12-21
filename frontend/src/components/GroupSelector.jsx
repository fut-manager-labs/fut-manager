import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { gruposApi } from "../services/api.js";
import GroupDialog from "./GroupDialog.jsx";

export default function GroupSelector({ grupos, grupo, selecionar, salvo }) {
  const [mode, setMode] = useState(null);
  const editing = mode === "edit";
  async function save(data) {
    const nome = data.get("nome").trim();
    if (!nome) throw new Error("Informe o nome do grupo.");
    salvo(await gruposApi.salvar(nome, editing ? grupo.id : null));
  }
  return (
    <div className="group-selector">
      {grupo && (
        <>
          <select
            aria-label="Grupo ativo"
            value={grupo.id}
            onChange={(e) => selecionar(Number(e.target.value))}
          >
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
          {grupo.papel === "administrador" && (
            <button
              type="button"
              className="icon-button"
              aria-label="Renomear grupo"
              title="Renomear grupo"
              onClick={() => setMode("edit")}
            >
              <Pencil size={16} />
            </button>
          )}
        </>
      )}
      <button
        className="button secondary"
        type="button"
        aria-label="Novo grupo"
        title="Novo grupo"
        onClick={() => setMode("new")}
      >
        <Plus size={17} /> <span>Novo grupo</span>
      </button>
      {mode && (
        <GroupDialog
          title={editing ? "Renomear grupo" : "Novo grupo"}
          action={editing ? "Salvar nome" : "Criar grupo"}
          onCancel={() => setMode(null)}
          onSave={save}
        >
          <label>
            Nome do grupo
            <input
              name="nome"
              defaultValue={editing ? grupo.nome : ""}
              required
              maxLength={100}
              placeholder="Futebol de quinta"
            />
          </label>
          {!editing && (
            <p className="hint">
              O novo grupo começa vazio. Para incluir alguém de outro elenco,
              abra o grupo de origem e use a opção de vincular na aba Atletas.
            </p>
          )}
        </GroupDialog>
      )}
    </div>
  );
}
