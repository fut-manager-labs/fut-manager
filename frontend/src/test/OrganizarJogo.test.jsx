import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import OrganizarJogo from "../pages/OrganizarJogo.jsx";
import { api } from "../services/api.js";

vi.mock("../services/api.js", () => ({
  api: { atletas: vi.fn(), sortear: vi.fn(), confirmar: vi.fn() },
}));
const atletas = [1, 2, 3, 4].map((id) => ({
  id,
  nome: `Atleta ${id}`,
  posicao: id <= 2 ? "Goleiro" : "Linha",
  rating: 7,
}));
const previa = {
  times: [
    {
      nome: "Time Verde",
      atletas: [atletas[0], atletas[2]],
      rating_total: 14,
      rating_medio: 7,
      sem_rating: [],
    },
    {
      nome: "Time Azul",
      atletas: [atletas[1], atletas[3]],
      rating_total: 14,
      rating_medio: 7,
      sem_rating: [],
    },
  ],
  diferenca: 0,
};

async function preparar() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <OrganizarJogo />
    </MemoryRouter>,
  );
  await user.click(await screen.findByLabelText(/Selecionar todos/));
  await user.click(screen.getByRole("button", { name: "Sortear times" }));
  await screen.findByRole("button", { name: "Confirmar e salvar times" });
  return user;
}
beforeEach(() => {
  vi.resetAllMocks();
  api.atletas.mockResolvedValue(atletas);
  api.sortear.mockResolvedValue(previa);
  api.confirmar.mockResolvedValue(
    previa.times.map((t, i) => ({ ...t, id: i + 1 })),
  );
});
describe("Confirmação do sorteio", () => {
  it("sortear, refazer e descartar não salvam times", async () => {
    const user = await preparar();
    expect(api.confirmar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Sortear novamente" }));
    await waitFor(() => expect(api.sortear).toHaveBeenCalledTimes(2));
    await user.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(api.confirmar).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Confirmar e salvar times" }),
    ).not.toBeInTheDocument();
  });
  it("confirma a composição exibida e impede cliques duplicados durante o envio", async () => {
    let resolver;
    api.confirmar.mockReturnValue(
      new Promise((resolve) => {
        resolver = resolve;
      }),
    );
    const user = await preparar();
    const button = screen.getByRole("button", {
      name: "Confirmar e salvar times",
    });
    await user.dblClick(button);
    expect(api.confirmar).toHaveBeenCalledTimes(1);
    expect(api.confirmar).toHaveBeenCalledWith(previa.times);
    expect(screen.getByRole("button", { name: "Salvando…" })).toBeDisabled();
    resolver(previa.times.map((t, i) => ({ ...t, id: i + 1 })));
    await screen.findByText("Times confirmados. Agora é com vocês!");
    expect(
      screen.getByRole("link", { name: "Registrar partida" }),
    ).toHaveAttribute("href", "/partidas?nova=1&time1=1&time2=2");
    expect(
      screen.queryByRole("button", { name: "Confirmar e salvar times" }),
    ).not.toBeInTheDocument();
  });
  it("mantém a prévia quando a confirmação falha e não tenta salvar automaticamente", async () => {
    api.confirmar.mockRejectedValue(new Error("Banco indisponível."));
    const user = await preparar();
    await user.click(
      screen.getByRole("button", { name: "Confirmar e salvar times" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Banco indisponível.",
    );
    expect(api.confirmar).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Confirmar e salvar times" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("region", { name: "Prévia do sorteio" }),
    ).toBeInTheDocument();
  });
  it("não permite sorteio sem os dois goleiros", async () => {
    api.atletas.mockResolvedValue(
      atletas.map((a) => ({ ...a, posicao: "Linha" })),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <OrganizarJogo />
      </MemoryRouter>,
    );
    await user.click(await screen.findByLabelText(/Selecionar todos/));
    expect(
      screen.getByRole("button", { name: "Sortear times" }),
    ).toBeDisabled();
    expect(api.sortear).not.toHaveBeenCalled();
  });
});
it("seleciona e desmarca somente os filtrados e preserva os demais no sorteio", async () => {
  api.atletas.mockResolvedValue(
    atletas.map((a, i) => ({
      ...a,
      nome: ["João", "José", "Ana", "Jorge"][i],
      categoria: i % 2 ? "avulso" : "mensalista",
    })),
  );
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <OrganizarJogo />
    </MemoryRouter>,
  );
  await user.click(await screen.findByRole("button", { name: /Mensalistas/ }));
  expect(screen.getByText("João").closest("label")).toHaveClass("monthly");
  expect(screen.queryByText("José")).not.toBeInTheDocument();
  await user.click(screen.getByLabelText(/Selecionar todos os filtrados/));
  expect(screen.getByText("2 selecionados")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /Avulsos/ }));
  await user.type(screen.getByLabelText("Pesquisar participantes"), "jose");
  expect(screen.getByText("José").closest("label")).toHaveClass("occasional");
  expect(screen.queryByText("Jorge")).not.toBeInTheDocument();
  const todos = screen.getByLabelText(/Selecionar todos os filtrados/);
  await user.click(todos);
  expect(screen.getByText("3 selecionados")).toBeInTheDocument();
  await user.click(todos);
  expect(screen.getByText("2 selecionados")).toBeInTheDocument();
  await user.click(todos);
  await user.clear(screen.getByLabelText("Pesquisar participantes"));
  expect(todos).toBePartiallyChecked();
  await user.click(screen.getByRole("button", { name: "Sortear times" }));
  expect(api.sortear).toHaveBeenCalledWith(
    expect.objectContaining({ atleta_ids: [1, 3, 2] }),
  );
  await screen.findByText("Confirmar e salvar times");
});
