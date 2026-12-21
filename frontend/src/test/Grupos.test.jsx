import { afterEach, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";

const ana = {
  id: 7,
  nome: "ANA",
  posicao: "Goleiro",
  rating_inicial: 8,
  rating: 9,
};
const bia = { ...ana, id: 8, nome: "BIA" };

function abrir(path) {
  const user = userEvent.setup();
  const respostas = {
    "/auth/sessao": { conta: { id: 1, nome: "Maria" } },
    "/grupos": [
      { id: 1, nome: "Terça", papel: "administrador" },
      { id: 2, nome: "Quinta", papel: "administrador" },
    ],
    "/artilharia?grupo_id=1": [
      {
        atleta_id: 1,
        nome: "Bia",
        colocacao: 1,
        gols: 5,
        jogos: 3,
        vitorias: 3,
      },
      {
        atleta_id: 2,
        nome: "João",
        colocacao: 2,
        gols: 5,
        jogos: 4,
        vitorias: 2,
      },
      {
        atleta_id: 3,
        nome: "Luís",
        colocacao: 2,
        gols: 5,
        jogos: 6,
        vitorias: 2,
      },
    ],
    "/artilharia?grupo_id=2": [
      {
        atleta_id: 4,
        nome: "Eva",
        colocacao: null,
        gols: 0,
        jogos: 0,
        vitorias: 0,
      },
    ],
    "/posicoes": [],
    "/funcoes": [],
    "/atletas?grupo_id=1": [ana, bia],
    "/atletas?grupo_id=2": [],
    "/atletas?grupo_id=3": [],
    "POST /grupos": { id: 3, nome: "Sábado", papel: "administrador" },
    "PATCH /grupos/3": { id: 3, nome: "Domingo", papel: "administrador" },
    "POST /atletas/7/vinculos?grupo_id=1": { ...ana, id: 10 },
    "/partidas?grupo_id=1": [
      {
        id: 5,
        vale_pontos: false,
        data: "2026-11-10",
        times: [],
        avaliacoes: [],
      },
    ],
    "/partidas?grupo_id=2": [],
    "POST /times/sorteio?grupo_id=1": {
      times: [ana, bia].map((a, i) => ({
        nome: ["A", "B"][i],
        atletas: [a],
        rating_total: 9,
        rating_medio: 9,
        sem_rating: [],
      })),
      diferenca: 0,
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, opts) => {
      const chave =
        (opts.method ? opts.method + " " : "") + url.replace(/^\/api/, "");
      if (!(chave in respostas)) throw new Error(chave);
      return { ok: true, status: 200, json: async () => respostas[chave] };
    }),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return user;
}
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("cria, seleciona e renomeia um grupo vazio", async () => {
  const user = abrir("/atletas");
  await screen.findByText("ANA");
  await user.click(screen.getByRole("button", { name: "Novo grupo" }));
  await user.type(screen.getByLabelText("Nome do grupo"), "Sábado");
  await user.click(screen.getByRole("button", { name: "Criar grupo" }));
  await screen.findByText("Seu elenco começa aqui");
  expect(screen.queryByText("ANA")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Grupo ativo")).toHaveValue("3");
  expect(localStorage.getItem("fut-manager.grupo.1")).toBe("3");
  await user.click(screen.getByRole("button", { name: "Renomear grupo" }));
  await user.clear(screen.getByLabelText("Nome do grupo"));
  await user.type(screen.getByLabelText("Nome do grupo"), "Domingo");
  await user.click(screen.getByText("Salvar nome"));
  expect(
    await screen.findByRole("option", { name: "Domingo" }),
  ).toBeInTheDocument();
});

it("vincula ao destino com nota própria e mantém o grupo de origem", async () => {
  const user = abrir("/atletas");
  await user.click(await screen.findByLabelText("Vincular ANA a outro grupo"));
  await user.selectOptions(screen.getByLabelText("Grupo de destino"), "2");
  const input = screen.getByLabelText(/Nota inicial no grupo/);
  await user.clear(input);
  await user.type(input, "5");
  await user.click(screen.getByText("Vincular atleta"));
  await screen.findByText("ANA também faz parte de Quinta.");
  expect(fetch).toHaveBeenCalledWith(
    "/api/atletas/7/vinculos?grupo_id=1",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        grupo_destino_id: 2,
        rating_inicial: 5,
        categoria: "avulso",
      }),
    }),
  );
  expect(screen.getByLabelText("Grupo ativo")).toHaveValue("1");
});

it("descarta a prévia e a seleção ao mudar o grupo", async () => {
  const user = abrir("/organizar");
  await user.click(await screen.findByLabelText(/Selecionar todos/));
  await user.click(screen.getByRole("button", { name: "Sortear times" }));
  await screen.findByText("Confirmar e salvar times");
  await user.selectOptions(screen.getByLabelText("Grupo ativo"), "2");
  expect(
    screen.queryByText("Confirmar e salvar times"),
  ).not.toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Grupo ativo"), "1");
  expect(await screen.findByLabelText(/Selecionar todos/)).not.toBeChecked();
});

it("identifica partidas históricas e filtra ao alternar grupos", async () => {
  const user = abrir("/partidas");
  await screen.findByText(/Histórica · sem pontuação/);
  await user.selectOptions(screen.getByLabelText("Grupo ativo"), "2");
  await screen.findByText("Nenhuma partida registrada");
  expect(screen.queryByText(/Histórica/)).not.toBeInTheDocument();
});

it("mostra gols, jogos, vitórias e preserva a colocação ao pesquisar", async () => {
  const user = abrir("/artilharia");
  await screen.findByRole("table", { name: "Artilharia por gols e vitórias" });
  expect(screen.getAllByText("2º")).toHaveLength(2);
  await user.type(screen.getByLabelText("Pesquisar na artilharia"), "joao");
  const linhas = screen.getAllByRole("row");
  expect(linhas).toHaveLength(2);
  expect([...linhas[1].cells].map((c) => c.textContent)).toEqual([
    "2º",
    "João#2",
    "5",
    "4",
    "2",
  ]);
  await user.selectOptions(screen.getByLabelText("Grupo ativo"), "2");
  await screen.findByText("Aguardando a primeira partida válida");
  expect(screen.getByText("Eva")).toBeInTheDocument();
  expect(screen.queryByText("João")).not.toBeInTheDocument();
  expect(screen.getByText("—")).toBeInTheDocument();
});
