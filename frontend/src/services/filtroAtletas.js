function normalizar(texto) {
  return texto
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

export function filtrarAtletas(atletas, nome, categoria, posicao = "") {
  const termo = normalizar(nome);
  return atletas.filter(
    (a) =>
      (!categoria || (a.categoria ?? "avulso") === categoria) &&
      (!posicao || String(a.posicao_id) === posicao) &&
      normalizar(a.nome).includes(termo),
  );
}
