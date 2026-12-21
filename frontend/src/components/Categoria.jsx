export function CampoCategoria({ valor = "avulso" }) {
  return (
    <label>
      Categoria no grupo
      <select name="categoria" defaultValue={valor} required>
        <option value="avulso">Avulso · por jogo</option>
        <option value="mensalista">Mensalista · por mês</option>
      </select>
    </label>
  );
}

export function FiltroCategoria({ atletas, valor, selecionar }) {
  const mensais = atletas.filter((a) => a.categoria === "mensalista").length;
  const opcoes = [
    ["", "Todos", atletas.length],
    ["mensalista", "Mensalistas", mensais],
    ["avulso", "Avulsos", atletas.length - mensais],
  ];
  return (
    <div
      className="category-filter"
      role="group"
      aria-label="Filtrar por categoria"
    >
      {opcoes.map(([tipo, nome, total]) => (
        <button
          key={tipo}
          type="button"
          aria-pressed={valor === tipo}
          onClick={() => selecionar(tipo)}
        >
          {nome} <span>{total}</span>
        </button>
      ))}
    </div>
  );
}

export function RotuloCategoria({ atleta }) {
  return (
    <span className="membership-label">
      {atleta.categoria === "mensalista" ? "Mensalista" : "Avulso"}
    </span>
  );
}
