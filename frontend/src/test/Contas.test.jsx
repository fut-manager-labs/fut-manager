import { afterEach, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { StrictMode } from "react";
import App from "../App.jsx";

const conta = { id: 2, nome: "Ana", email: "ana@example.com" };
function abrir({
  sessao = { conta },
  papel = "administrador",
  path = "/atletas",
  revogado = false,
  ativo = false,
} = {}) {
  const requests = [];
  const membros = [{ ...conta, papel }];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, opts) => {
      const route = url.slice(4);
      const method = opts.method || "GET";
      const body = opts.body ? JSON.parse(opts.body) : null;
      requests.push({ method, route, body });
      const resposta = {
        "/auth/sessao": sessao,
        "/auth/login": conta,
        "/auth/cadastro": conta,
        "/auth/codigo": { mensagem: "Confira seu e-mail." },
        "/auth/redefinir": null,
        "/auth/logout": null,
        "/grupos": [{ id: 1, nome: "Terça", papel }],
        "/atletas?grupo_id=1": [{ id: 5, nome: "LIA", posicao: "Linha" }],
        "/posicoes": [],
        "/funcoes": [],
        "/grupos/1/acessos": membros,
        "/grupos/1/convite": { ativo },
        "/atletas?grupo_id=2": [],
        "/times?grupo_id=2": [],
        "/times?grupo_id=1": [],
      };
      if (route === "/grupos/1/convite" && method === "POST")
        resposta[route] = { token: "x".repeat(43) };
      if (route === "/convites/aceitar") {
        if (revogado)
          return { ok: false, status: 404, json: async () => ({ detail: "Convite inválido ou revogado." }) };
        resposta[route] = { id: 2, nome: "Quinta", papel };
      }
      if (route === "/grupos" && requests.some((r) => r.route === "/convites/aceitar") && !revogado)
        resposta[route].push({ id: 2, nome: "Quinta", papel });
      if (route === "/grupos/1/acessos" && method === "POST")
        membros.push({ ...body, id: 3, nome: "Bia" });
      if (route === "/grupos/1/acessos/3") {
        if (method === "PATCH") membros[1].papel = body.papel;
        if (method === "DELETE") membros.pop();
        return { ok: true, status: 204 };
      }
      if (!(route in resposta)) throw new Error(route);
      return {
        ok: true,
        status: 200,
        json: async () => structuredClone(resposta[route]),
      };
    }),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      {path.startsWith("/convite") ? <StrictMode><App /></StrictMode> : <App />}
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), requests };
}
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("pede o código somente no primeiro cadastro e abre o grupo", async () => {
  const { user, requests } = abrir({
    sessao: { conta: null, primeiro_acesso: true },
  });
  await user.type(await screen.findByLabelText("Nome"), "Ana");
  expect(requests).toHaveLength(1);
  await user.type(screen.getByLabelText("E-mail"), conta.email);
  const senha = screen.getByLabelText(/^Senha/);
  expect(senha).toHaveAttribute("minlength", "7");
  await user.type(senha, "teste07");
  await user.type(
    screen.getByLabelText("Código de primeiro acesso"),
    "codigo local",
  );
  await user.click(screen.getByRole("button", { name: "Criar conta" }));
  await screen.findByText("LIA");
  expect(requests[1]).toEqual({
    method: "POST",
    route: "/auth/cadastro",
    body: {
      nome: "Ana",
      email: conta.email,
      senha: "teste07",
      codigo: "codigo local",
    },
  });
  expect(localStorage.length).toBe(0);
});

it("permite escolher cadastro ou login, e remove o painel ao sair", async () => {
  const { user, requests } = abrir({ sessao: { conta: null } });
  await user.click(await screen.findByText("Criar uma conta"));
  expect(
    screen.queryByLabelText("Código de primeiro acesso"),
  ).not.toBeInTheDocument();
  await user.click(screen.getByText("Já tenho conta. Entrar"));
  await user.type(screen.getByLabelText("E-mail"), conta.email);
  await user.type(screen.getByLabelText(/^Senha/), "senha de teste");
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByText("LIA");
  await user.click(screen.getByRole("button", { name: "Sair da conta" }));
  await screen.findByText("Entrar no Fut Manager");
  expect(screen.queryByText("LIA")).not.toBeInTheDocument();
  expect(requests.at(-1).route).toBe("/auth/logout");
});

it.each(["consulta", "organizador"])("limita as ações de %s", async (papel) => {
  abrir({ papel });
  await screen.findByText("LIA");
  expect(screen.queryByText("Acessos")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Renomear grupo")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Excluir LIA")).not.toBeInTheDocument();
  expect(Boolean(screen.queryByText("Cadastrar atleta"))).toBe(
    papel === "organizador",
  );
  expect(Boolean(screen.queryByLabelText("Editar LIA"))).toBe(
    papel === "organizador",
  );
});

it("administra o acesso de outra pessoa sem permitir autoexclusão", async () => {
  const { user, requests } = abrir({ path: "/acessos" });
  await screen.findByText("Ana (você)");
  expect(
    screen.queryByLabelText("Remover acesso de Ana"),
  ).not.toBeInTheDocument();
  await user.click(screen.getByText("Adicionar pessoa"));
  await user.type(screen.getByLabelText("E-mail da conta"), "bia@example.com");
  await user.click(screen.getByText("Conceder acesso"));
  await user.click(await screen.findByLabelText("Editar acesso de Bia"));
  await user.selectOptions(screen.getByLabelText("Permissão"), "organizador");
  await user.click(screen.getByText("Salvar permissão"));
  await screen.findByText("Permissão atualizada.");
  expect(requests).toContainEqual({
    route: "/grupos/1/acessos/3",
    method: "PATCH",
    body: { papel: "organizador" },
  });
  await user.click(await screen.findByLabelText("Remover acesso de Bia"));
  await user.click(
    within(screen.getByRole("dialog")).getByText("Remover acesso"),
  );
  await screen.findByText("Acesso removido deste grupo.");
  expect(screen.queryByText("Bia")).not.toBeInTheDocument();
});

const token = "x".repeat(43);
const convite = "/convite#" + token;

it("confirma o e-mail no cadastro e mantém o convite pendente", async () => {
  const { user, requests } = abrir({
    path: convite, sessao: { conta: null, email_ativo: true }, papel: "consulta",
  });
  await user.click(await screen.findByText("Criar uma conta"));
  await user.type(screen.getByLabelText("Nome"), conta.nome);
  await user.type(screen.getByLabelText("E-mail"), conta.email);
  await user.click(screen.getByText("Enviar código por e-mail"));
  await screen.findByText("Confira seu e-mail.");
  expect(requests.at(-1).body).toEqual({ email: conta.email, finalidade: "cadastro" });
  await user.type(screen.getByLabelText("Código do e-mail"), "01234567");
  await user.type(screen.getByLabelText(/^Senha/), "teste07");
  await user.click(screen.getByText("Criar conta"));
  expect(await screen.findByLabelText("Grupo ativo")).toHaveValue("2");
  expect(requests.find((r) => r.route === "/auth/cadastro").body.codigo_email).toBe("01234567");
});

it("permite redefinir a senha e exige novo login", async () => {
  const { user, requests } = abrir({ sessao: { conta: null, email_ativo: true } });
  await user.click(await screen.findByText("Esqueci minha senha"));
  await user.type(screen.getByLabelText("E-mail"), conta.email);
  await user.click(screen.getByText("Enviar código por e-mail"));
  await screen.findByText("Confira seu e-mail.");
  expect(requests.at(-1).body.finalidade).toBe("recuperacao");
  await user.type(screen.getByLabelText("Código do e-mail"), "12345678");
  await user.type(screen.getByLabelText(/^Nova senha/), "teste07");
  await user.click(screen.getByText("Salvar nova senha"));
  await screen.findByText("Senha atualizada. Entre com a nova senha.");
  expect(requests.at(-1).route).toBe("/auth/redefinir");
  expect(screen.getByLabelText(/^Senha/)).toHaveValue("");
});

it("gera, copia e revoga o convite do grupo ativo", async () => {
  const { user, requests } = abrir({ path: "/acessos" });
  await user.click(await screen.findByText("Gerar link"));
  await user.click(screen.getByText("Criar convite"));
  await user.click(await screen.findByText("Copiar link"));
  expect(await navigator.clipboard.readText()).toBe(location.origin + convite);
  await user.click(screen.getByText("Revogar link"));
  await user.click(screen.getByText("Confirmar revogação"));
  await screen.findByText("Gerar link");
  expect(screen.queryByLabelText("Link de convite")).not.toBeInTheDocument();
  expect(requests.filter((r) => r.route === "/grupos/1/convite").map((r) => r.method))
    .toEqual(["GET", "POST", "DELETE"]);
});

it("pede confirmação antes de substituir o link ativo", async () => {
  const { user, requests } = abrir({ path: "/acessos", ativo: true });
  await user.click(await screen.findByText("Substituir link"));
  await user.click(screen.getByText("Cancelar"));
  expect(requests.some((r) => r.method === "POST")).toBe(false);
  await user.click(screen.getByText("Substituir link"));
  await user.click(screen.getByText("Confirmar substituição"));
  expect(await screen.findByLabelText("Link de convite")).toHaveValue(location.origin + convite);
});

it.each(["login", "cadastro", "sessão ativa"])("abre o grupo do convite após %s", async (modo) => {
  const conectado = modo === "sessão ativa";
  const papel = conectado ? "organizador" : "consulta";
  localStorage.setItem("fut-manager.grupo.2", "1");
  const { user, requests } = abrir({
    path: convite, papel, sessao: { conta: conectado ? conta : null },
  });
  if (!conectado) {
    await screen.findByText("CONVITE DE GRUPO");
    if (modo === "cadastro") {
      await user.click(screen.getByText("Criar uma conta"));
      await user.type(screen.getByLabelText("Nome"), conta.nome);
    }
    await user.type(screen.getByLabelText("E-mail"), conta.email);
    await user.type(screen.getByLabelText(/^Senha/), "teste07");
    expect(requests.every((r) => r.route === "/auth/sessao")).toBe(true);
    await user.click(screen.getByRole("button", {
      name: modo === "login" ? "Entrar" : "Criar conta",
    }));
  }
  expect(await screen.findByLabelText("Grupo ativo")).toHaveValue("2");
  expect(localStorage.getItem("fut-manager.grupo.2")).toBe("2");
  expect(requests.filter((r) => r.route === "/convites/aceitar")).toEqual([
    { method: "POST", route: "/convites/aceitar", body: { token } },
  ]);
  expect(screen.getByText(/Você está no grupo Quinta/)).toHaveTextContent(papel);
  expect(requests.some((r) => r.route.includes(token))).toBe(false);
});

it("explica a revogação e permite voltar aos grupos sem perder a sessão", async () => {
  const { user, requests } = abrir({ path: convite, revogado: true });
  await screen.findByText("Convite inválido ou revogado.");
  await user.click(screen.getByText("Ir para meus grupos"));
  expect(await screen.findByLabelText("Grupo ativo")).toHaveValue("1");
  expect(requests.filter((r) => r.route === "/convites/aceitar")).toHaveLength(1);
});
