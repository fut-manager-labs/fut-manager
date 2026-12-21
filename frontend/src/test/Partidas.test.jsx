import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Partidas from "../pages/Partidas.jsx";
import Times from "../pages/Times.jsx";
import { api } from "../services/api.js";

vi.mock("../services/api.js", () => ({
  api: {
    partidas: vi.fn(),
    registrarPartida: vi.fn(),
    corrigirPartida: vi.fn(),
    timesDaPartida: vi.fn(),
    excluirPartida: vi.fn(),
    times: vi.fn(),
    excluirTime: vi.fn(),
  },
}));
const times = [
  {
    id: 1,
    nome: "Verde",
    atletas: [{ id: 1, nome: "ANA", posicao: "Goleiro" }],
  },
  {
    id: 2,
    nome: "Azul",
    atletas: [{ id: 2, nome: "BIA", posicao: "Goleiro" }],
  },
];
const partida = {
  id: 7,
  data: "2026-12-14",
  times: [
    { id: 1, nome: "Verde", gols: 3 },
    { id: 2, nome: "Azul", gols: 1 },
  ],
  avaliacoes: [{ atleta_id: 1, nome: "ANA", nota: 8.5 }],
};
beforeEach(() => {
  vi.resetAllMocks();
  api.partidas.mockResolvedValue([partida]);
  api.timesDaPartida.mockResolvedValue(times);
  api.excluirPartida.mockResolvedValue(null);
  api.times.mockResolvedValue(times);
  api.excluirTime.mockResolvedValue(null);
});
async function abrir(Page = Partidas) {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  );
  await screen.findByRole("button", {
    name: Page === Partidas ? "Excluir partida #7" : "Excluir time Verde",
  });
  return user;
}
it("exibe data sem deslocamento de fuso, placar, participantes e avaliações", async () => {
  const user = await abrir();
  expect(screen.getByText("14/12/2026")).toBeInTheDocument();
  expect(screen.getByLabelText("Placar da partida #7")).toHaveTextContent(
    "Verde3Azul1",
  );
  await user.click(screen.getByRole("button", { name: "Ver detalhes" }));
  const details = screen.getByRole("region", {
    name: "Detalhes da partida #7",
  });
  expect(await within(details).findByText("BIA")).toBeInTheDocument();
  expect(within(details).getByText("8.5")).toBeInTheDocument();
  expect(api.timesDaPartida).toHaveBeenCalledWith(7);
});
it("cancelar não exclui partida; confirmação bloqueia duplicação e recarrega histórico", async () => {
  let resolve;
  api.excluirPartida.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Excluir partida #7" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("será recalculado");
  await user.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(api.excluirPartida).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Excluir partida #7" }));
  await user.dblClick(
    screen.getByRole("button", { name: "Confirmar exclusão" }),
  );
  expect(api.excluirPartida).toHaveBeenCalledTimes(1);
  expect(api.excluirPartida).toHaveBeenCalledWith(7);
  expect(screen.getByRole("button", { name: "Excluindo…" })).toBeDisabled();
  api.partidas.mockResolvedValue([]);
  resolve(null);
  await screen.findByText("Nenhuma partida registrada");
  expect(screen.getByRole("status")).toHaveTextContent("ratings recalculados");
  expect(api.excluirTime).not.toHaveBeenCalled();
});
it("falha ao excluir mantém a partida e informa o erro", async () => {
  api.excluirPartida.mockRejectedValue(
    new Error("Não foi possível concluir a operação no banco."),
  );
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Excluir partida #7" }));
  await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("banco");
  expect(
    screen.getByRole("button", { name: "Excluir partida #7" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});
it("histórico ordena partidas recentes primeiro e permite recuperar falha de consulta", async () => {
  api.partidas
    .mockRejectedValueOnce(new Error("Conexão indisponível"))
    .mockResolvedValue([
      { ...partida, id: 8, data: null },
      partida,
      { ...partida, id: 9, data: "2026-12-15" },
    ]);
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Partidas />
    </MemoryRouter>,
  );
  await user.click(
    await screen.findByRole("button", { name: "Tentar novamente" }),
  );
  await screen.findByText("15/12/2026");
  const items = screen.getAllByRole("article");
  expect(items[0]).toHaveTextContent("PARTIDA #9");
  expect(items[1]).toHaveTextContent("PARTIDA #7");
  expect(items[2]).toHaveTextContent("Data não informada");
});
it("time vinculado permanece após erro e orienta excluir partidas antes", async () => {
  api.excluirTime.mockRejectedValue(
    new Error(
      "Time vinculado a uma partida. Exclua a partida antes de excluir o time.",
    ),
  );
  const user = await abrir(Times);
  await user.click(screen.getByRole("button", { name: "Excluir time Verde" }));
  await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Time vinculado");
  expect(
    screen.getByRole("button", { name: "Excluir time Verde" }),
  ).toBeInTheDocument();
  expect(api.excluirPartida).not.toHaveBeenCalled();
});
it("excluir time exige confirmação e remove somente o time selecionado da lista", async () => {
  const user = await abrir(Times);
  await user.click(screen.getByRole("button", { name: "Excluir time Verde" }));
  await user.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(api.excluirTime).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Excluir time Verde" }));
  api.times.mockResolvedValue([times[1]]);
  await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "atletas foram preservados",
  );
  expect(api.excluirTime).toHaveBeenCalledWith(1);
  expect(
    await screen.findByRole("button", { name: "Excluir time Azul" }),
  ).toBeInTheDocument();
});
it("registra participantes, gol, assistência e nota após revisar", async () => {
  const user = await abrir();
  api.times.mockResolvedValue([
    {
      ...times[0],
      atletas: [...times[0].atletas, { id: 3, nome: "CIDA", posicao: "Linha" }],
    },
    {
      ...times[1],
      atletas: [...times[1].atletas, { id: 4, nome: "DANI", posicao: "Linha" }],
    },
  ]);
  api.registrarPartida.mockResolvedValue({ id: 8 });
  await user.click(screen.getByText("Registrar partida"));
  await user.selectOptions(await screen.findByLabelText("Time 1"), "1");
  await user.selectOptions(screen.getByLabelText("Time 2"), "2");
  await user.click(screen.getByLabelText("DANI jogou por Azul"));
  await user.type(screen.getByLabelText("Gols de ANA por Verde"), "1");
  await user.type(screen.getByLabelText("Assistências de CIDA por Verde"), "1");
  await user.type(screen.getByLabelText("Nota de ANA por Verde"), "8");
  await user.click(screen.getByText("Conferir resultado"));
  expect(api.registrarPartida).not.toHaveBeenCalled();
  await user.click(screen.getByText("Confirmar e salvar"));
  await screen.findByText("Partida registrada.");
  expect(api.registrarPartida).toHaveBeenCalledWith(
    expect.objectContaining({
      time1_id: 1,
      time2_id: 2,
      gols1: 1,
      gols2: 0,
      vale_pontos: true,
      participantes: [
        { time_id: 1, atleta_id: 1, gols: 1, assistencias: 0, nota: 8 },
        { time_id: 1, atleta_id: 3, gols: 0, assistencias: 1 },
        { time_id: 2, atleta_id: 2, gols: 0, assistencias: 0 },
      ],
    }),
  );
});
it("corrige uma partida histórica preservando o indicador e os gols sem autor", async () => {
  api.partidas.mockResolvedValue([
    {
      ...partida,
      vale_pontos: false,
      participantes: [
        { atleta_id: 1, time_id: 1, gols: 2, assistencias: 0 },
        { atleta_id: 2, time_id: 2, gols: 1, assistencias: 0 },
      ],
    },
  ]);
  const user = await abrir();
  api.corrigirPartida.mockResolvedValue({ id: 7 });
  await user.click(screen.getByLabelText("Corrigir partida #7"));
  const gols = await screen.findByLabelText("Gols de ANA por Verde");
  expect(gols).toHaveValue(2);
  expect(screen.getByLabelText("Nota de ANA por Verde")).toHaveValue(8.5);
  expect(screen.getByLabelText("Gols sem autor de Verde")).toHaveValue(1);
  expect(
    screen.queryByLabelText("Vale pontos para a classificação"),
  ).not.toBeInTheDocument();
  await user.clear(gols);
  await user.type(gols, "4");
  await user.click(screen.getByText("Conferir resultado"));
  await user.click(screen.getByText("Confirmar e salvar"));
  await screen.findByText("Partida corrigida.");
  expect(api.corrigirPartida).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ gols1: 5, sem_autor1: 1 }),
  );
  expect(api.corrigirPartida.mock.calls[0][1]).not.toHaveProperty(
    "vale_pontos",
  );
});
it("perfil de consulta não pode registrar, corrigir ou excluir", async () => {
  render(
    <MemoryRouter>
      <Partidas admin={false} editar={false} />
    </MemoryRouter>,
  );
  await screen.findByText("14/12/2026");
  expect(screen.queryByText("Registrar partida")).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText("Corrigir partida #7"),
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Excluir partida #7")).not.toBeInTheDocument();
});
it("abre a ficha com os times confirmados e impede assistência própria", async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/partidas?nova=1&time1=1&time2=2"]}>
      <Partidas />
    </MemoryRouter>,
  );
  await user.type(await screen.findByLabelText("Gols de ANA por Verde"), "1");
  await user.type(screen.getByLabelText("Assistências de ANA por Verde"), "1");
  await user.click(screen.getByText("Conferir resultado"));
  expect(screen.getByRole("alert")).toHaveTextContent("próprio gol");
  expect(api.registrarPartida).not.toHaveBeenCalled();
});
