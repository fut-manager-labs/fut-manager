import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Atletas from "../pages/Atletas.jsx";
import { api } from "../services/api.js";

vi.mock("../services/api.js", () => ({
  api: {
    atletas: vi.fn(),
    posicoes: vi.fn(),
    funcoes: vi.fn(),
    cadastrar: vi.fn(),
    editar: vi.fn(),
    excluir: vi.fn(),
  },
}));
const ana = {
  id: 1,
  nome: "ANA",
  categoria: "avulso",
  posicao_id: 1,
  posicao: "Goleiro",
  funcao_id: 2,
  rating_inicial: 8,
  rating: 8.5,
};
async function abrir() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Atletas />
    </MemoryRouter>,
  );
  await screen.findByRole("button", { name: "Editar ANA" });
  return user;
}
beforeEach(() => {
  vi.resetAllMocks();
  api.atletas.mockResolvedValue([ana]);
  api.posicoes.mockResolvedValue([
    { id: 1, nome: "Goleiro" },
    { id: 6, nome: "Linha" },
  ]);
  api.funcoes.mockResolvedValue([{ id: 2, nome: "Jogador" }]);
  api.editar.mockResolvedValue({});
  api.excluir.mockResolvedValue(null);
});
describe("Gestão de atletas", () => {
  it("edita os campos atuais sem enviar notas e atualiza a lista", async () => {
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Editar ANA" }));
    expect(screen.getByLabelText("Nome")).toHaveValue("ANA");
    expect(screen.getByLabelText("Função")).toHaveValue("2");
    expect(
      screen.queryByLabelText("Nota inicial (0 a 10)"),
    ).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Nome"));
    await user.type(screen.getByLabelText("Nome"), "Bia");
    await user.selectOptions(screen.getByLabelText("Posição"), "6");
    await user.selectOptions(screen.getByLabelText("Função"), "");
    await user.selectOptions(
      screen.getByLabelText("Categoria no grupo"),
      "mensalista",
    );
    api.atletas.mockResolvedValue([
      { ...ana, nome: "Bia", posicao_id: 6, posicao: "Linha", funcao_id: null },
    ]);
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await screen.findByText("Atleta atualizado com sucesso.");
    expect(api.editar).toHaveBeenCalledWith(1, {
      nome: "Bia",
      categoria: "mensalista",
      posicao_id: 6,
      funcao_id: null,
    });
    expect(
      await screen.findByRole("button", { name: "Editar Bia" }),
    ).toBeEnabled();
    expect(api.cadastrar).not.toHaveBeenCalled();
  });
  it("combina nome, posição e categoria no elenco", async () => {
    api.atletas.mockResolvedValue([
      ana,
      { ...ana, id: 2, nome: "Ângela", categoria: "mensalista" },
      {
        ...ana,
        id: 3,
        nome: "Beatriz",
        categoria: "mensalista",
        posicao_id: 6,
      },
    ]);
    const user = await abrir();
    expect(screen.getByText("Ângela").closest("tr")).toHaveClass("monthly");
    expect(screen.getByText("ANA").closest("tr")).toHaveClass("occasional");
    await user.click(screen.getByRole("button", { name: /Mensalistas/ }));
    expect(screen.queryByText("ANA")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Pesquisar atletas"), "an");
    expect(screen.queryByText("Beatriz")).not.toBeInTheDocument();
    expect(screen.getByText("Ângela")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Filtrar por posição"), "6");
    expect(screen.getByText("Nenhum atleta encontrado")).toBeInTheDocument();
  });
  it("cancelar a exclusão não envia DELETE", async () => {
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Excluir ANA" }));
    const dialog = screen.getByRole("dialog", { name: "Excluir atleta?" });
    expect(within(dialog).getByText("ANA")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Cancelar" }),
    ).toHaveFocus();
    expect(api.excluir).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.excluir).not.toHaveBeenCalled();
  });
  it("mostra o bloqueio por vínculos e preserva o atleta", async () => {
    api.excluir.mockRejectedValue(
      new Error(
        "Atleta vinculado a um time ou partida; exclusão bloqueada para preservar o histórico.",
      ),
    );
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Excluir ANA" }));
    await user.click(
      screen.getByRole("button", { name: "Confirmar exclusão" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "exclusão bloqueada",
    );
    expect(
      screen.getByRole("button", { name: "Editar ANA" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(api.excluir).toHaveBeenCalledTimes(1);
  });
  it("confirma uma única exclusão durante o envio e recarrega a lista", async () => {
    let resolve;
    api.excluir.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Excluir ANA" }));
    await user.dblClick(
      screen.getByRole("button", { name: "Confirmar exclusão" }),
    );
    expect(api.excluir).toHaveBeenCalledTimes(1);
    expect(api.excluir).toHaveBeenCalledWith(1);
    expect(screen.getByRole("button", { name: "Excluindo…" })).toBeDisabled();
    api.atletas.mockResolvedValue([]);
    resolve(null);
    await screen.findByText("Atleta ANA excluído com sucesso.");
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Editar ANA" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("permite cadastrar um novo atleta junto da lista", async () => {
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Cadastrar atleta" }));
    await user.type(screen.getByLabelText("Nome"), "Pedro");
    await user.selectOptions(
      screen.getByLabelText("Categoria no grupo"),
      "mensalista",
    );
    await user.selectOptions(screen.getByLabelText("Posição"), "6");
    await user.type(screen.getByLabelText("Nota inicial (0 a 10)"), "7.5");
    await user.click(screen.getByRole("button", { name: "Salvar atleta" }));
    await screen.findByText("Atleta cadastrado com sucesso.");
    expect(api.cadastrar).toHaveBeenCalledWith({
      nome: "Pedro",
      categoria: "mensalista",
      posicao_id: 6,
      rating_inicial: 7.5,
    });
  });
});
