import { expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TeamCard } from "../components/Shared.jsx";

it.each([true, false])(
  "mostra posições com goleiros primeiro, prévia=%s",
  (preview) => {
    const atletas = [
      { id: 1, nome: "Ana", posicao: "Linha" },
      { id: 2, nome: "Bia", posicao: "Goleiro" },
      { id: 3, nome: "Caio", posicao: "Goleiro" },
    ];
    render(
      <TeamCard
        preview={preview}
        team={{
          id: 1,
          nome: "Verde",
          atletas,
          rating_total: 21,
          rating_medio: 7,
          sem_rating: [],
        }}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]).getByText("Bia")).toBeInTheDocument();
    expect(within(items[1]).getByText("Caio")).toBeInTheDocument();
    expect(within(items[2]).getByText("Ana")).toBeInTheDocument();
    expect(within(items[0]).getByText("Goleiro")).toBeInTheDocument();
    expect(within(items[2]).getByText("Linha")).toBeInTheDocument();
    expect(atletas[0].nome).toBe("Ana");
  },
);
it("ordena por posição e exibe a nota individual e a referência", () => {
  const atletas = [
    "Atacante",
    "Lateral",
    "Linha",
    "Meio-campo",
    "Goleiro",
    "Zagueiro",
  ].map((posicao, id) => ({
    id,
    nome: "Atleta " + id,
    posicao,
    rating: id === 2 ? null : 7.5,
  }));
  render(
    <TeamCard
      preview
      team={{ atletas, nome: "Verde", sem_rating: ["Atleta 2"] }}
    />,
  );
  const linhas = screen.getAllByRole("listitem");
  expect(linhas.map((l) => l.querySelector("small").textContent)).toEqual([
    "Goleiro",
    "Zagueiro",
    "Lateral",
    "Meio-campo",
    "Atacante",
    "Linha",
  ]);
  expect(linhas[0]).toHaveTextContent("Nota 7.5");
  expect(linhas[5]).toHaveTextContent("Ref. 5.0");
});
