const ordem = [
  "goleiro",
  "zagueiro",
  "lateral",
  "meio-campo",
  "atacante",
  "linha",
];

function indice(atleta) {
  const idx = ordem.indexOf(atleta.posicao?.trim().toLocaleLowerCase("pt-BR"));
  return idx === -1 ? ordem.length : idx;
}

export function porPosicao(atletas) {
  return [...atletas].sort(
    (a, b) =>
      indice(a) - indice(b) ||
      a.nome.localeCompare(b.nome, "pt-BR") ||
      a.id - b.id,
  );
}
