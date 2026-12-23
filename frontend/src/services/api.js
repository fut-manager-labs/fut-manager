const base = import.meta.env.VITE_API_URL || "/api";

export async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      credentials: "include",
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error(
      "Não foi possível conectar à API. Confira se o backend está em execução.",
    );
  }
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("sessao-expirada"));
    const detail = data?.detail;
    throw new Error(
      Array.isArray(detail)
        ? detail
            .map((item) => `${item.loc.slice(1).join(".")}: ${item.msg}`)
            .join("; ")
        : typeof detail === "string"
          ? detail
          : "Não foi possível concluir a operação. Tente novamente.",
    );
  }
  return data;
}

const enviar = (path, data, method = "POST") =>
  request(path, { method, body: JSON.stringify(data) });
export const contasApi = {
  sessao: () => request("/auth/sessao"),
  entrar: (dados) => enviar("/auth/login", dados),
  cadastrar: (dados) => enviar("/auth/cadastro", dados),
  solicitarCodigo: (email, finalidade) => enviar("/auth/codigo", { email, finalidade }),
  redefinir: (dados) => enviar("/auth/redefinir", dados),
  sair: () => enviar("/auth/logout"),
};

export const gruposApi = {
  listar: () => request("/grupos"),
  aceitarConvite: (token) => enviar("/convites/aceitar", { token }),
  salvar: (nome, id) =>
    request(id ? `/grupos/${id}` : "/grupos", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify({ nome }),
    }),
};

export function createApi(grupoId) {
  const scoped = (path, options) =>
    request(`${path}?grupo_id=${grupoId}`, options);
  const post = (path, data) =>
    scoped(path, { method: "POST", body: JSON.stringify(data) });
  return {
    convite: () => request(`/grupos/${grupoId}/convite`),
    gerarConvite: () => enviar(`/grupos/${grupoId}/convite`),
    revogarConvite: () =>
      request(`/grupos/${grupoId}/convite`, { method: "DELETE" }),
    acessos: () => request(`/grupos/${grupoId}/acessos`),
    adicionar: (data) => enviar(`/grupos/${grupoId}/acessos`, data),
    alterar: (id, papel) =>
      enviar(`/grupos/${grupoId}/acessos/${id}`, { papel }, "PATCH"),
    remover: (id) =>
      request(`/grupos/${grupoId}/acessos/${id}`, { method: "DELETE" }),
    vincular: (id, data) => post(`/atletas/${id}/vinculos`, data),
    atletas: () => scoped("/atletas"),
    posicoes: () => request("/posicoes"),
    funcoes: () => request("/funcoes"),
    cadastrar: (data) => post("/atletas", data),
    editar: (id, data) =>
      scoped(`/atletas/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    excluir: (id) => scoped(`/atletas/${id}`, { method: "DELETE" }),
    times: () => scoped("/times"),
    excluirTime: (id) => scoped(`/times/${id}`, { method: "DELETE" }),
    artilharia: () => scoped("/artilharia"),
    partidas: () => scoped("/partidas"),
    registrarPartida: (data) => post("/partidas", data),
    corrigirPartida: (id, data) =>
      scoped(`/partidas/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    timesDaPartida: (id) => scoped(`/partidas/${id}/times`),
    excluirPartida: (id) => scoped(`/partidas/${id}`, { method: "DELETE" }),
    sortear: (data) => post("/times/sorteio", data),
    confirmar: (times) =>
      post("/times/confirmacao", {
        confirmado: true,
        times: times.map((t) => ({
          nome: t.nome,
          atleta_ids: t.atletas.map((a) => a.id),
        })),
      }),
  };
}

export const api = createApi(1);
