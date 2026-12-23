import { useCallback, useMemo, useState, useEffect } from "react";
import Login from "./pages/Login.jsx";
import Acessos from "./pages/Acessos.jsx";
import { contasApi, gruposApi, createApi } from "./services/api.js";
import { useResource } from "./hooks/useResource.js";
import { ResourceState } from "./components/Shared.jsx";
import GroupSelector from "./components/GroupSelector.jsx";
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AceitarConvite from "./pages/AceitarConvite.jsx";
import {
  LayoutDashboard,
  Users,
  Shuffle,
  Shield,
  CalendarDays,
  Trophy,
  UserCog,
  LogOut,
} from "lucide-react";
import Inicio from "./pages/Inicio.jsx";
import Atletas from "./pages/Atletas.jsx";
import OrganizarJogo from "./pages/OrganizarJogo.jsx";
import Times from "./pages/Times.jsx";
import Football from "./components/Football.jsx";
import Artilharia from "./pages/Artilharia.jsx";
import Partidas from "./pages/Partidas.jsx";

const links = [
  ["/", "Visão geral", LayoutDashboard],
  ["/atletas", "Atletas", Users],
  ["/organizar", "Organizar jogo", Shuffle],
  ["/times", "Times salvos", Shield],
  ["/partidas", "Histórico de partidas", CalendarDays],
  ["/artilharia", "Artilharia", Trophy],
  ["/acessos", "Acessos", UserCog],
];
export default function App() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const convite = pathname === "/convite";
  const sessao = useResource(contasApi.sessao);
  const { setData } = sessao;
  const concluirConvite = useCallback((grupo) => {
    setData((atual) => ({ ...atual, entrada: grupo }));
    navigate("/", { replace: true });
  }, [navigate, setData]);
  useEffect(() => {
    const expirar = () => setData((atual) => ({ email_ativo: atual?.email_ativo, conta: null }));
    window.addEventListener("sessao-expirada", expirar);
    return () => window.removeEventListener("sessao-expirada", expirar);
  }, [setData]);
  if (sessao.loading || sessao.error)
    return (
      <main>
        <ResourceState {...sessao} />
      </main>
    );
  const conta = sessao.data?.conta;
  if (!conta)
    return (
      <Login
        convite={convite}
        emailAtivo={sessao.data?.email_ativo}
        primeiro={sessao.data?.primeiro_acesso}
        onLogin={(conta) => setData({ conta, email_ativo: sessao.data?.email_ativo })}
      />
    );
  if (convite)
    return (
      <AceitarConvite
        key={hash}
        token={hash.slice(1)}
        concluir={concluirConvite}
      />
    );
  return (
    <Painel
      key={conta.id}
      conta={conta}
      entrada={sessao.data.entrada}
      aoSair={() => setData({ conta: null, email_ativo: sessao.data?.email_ativo })}
    />
  );
}

function Painel({ conta, aoSair, entrada }) {
  const storageKey = "fut-manager.grupo." + conta.id;
  const [erro, setErro] = useState("");
  async function sair() {
    try {
      await contasApi.sair();
      aoSair();
    } catch (e) {
      setErro(e.message);
    }
  }
  const resource = useResource(gruposApi.listar);
  const grupos = resource.data || [];
  const [selected, setSelected] = useState(() => {
    if (entrada) return entrada.id;
    try {
      return Number(localStorage.getItem(storageKey));
    } catch {
      return null;
    }
  });
  const grupo = grupos.find((g) => g.id === selected) || grupos[0];
  const [mostrarEntrada, setMostrarEntrada] = useState(Boolean(entrada));
  useEffect(() => {
    if (selected) {
      try {
        localStorage.setItem(storageKey, String(selected));
      } catch {
        /* A seleção continua válida nesta aba. */
      }
    }
  }, [selected, storageKey]);
  const grupoId = grupo?.id;
  const admin = grupo?.papel === "administrador";
  const editar = admin || grupo?.papel === "organizador";
  const permissoes = { admin, editar };
  const visiveis = links.filter(
    ([path]) =>
      path === "/" ||
      (grupo &&
        (path === "/acessos" ? admin : path === "/organizar" ? editar : true)),
  );
  const api = useMemo(() => (grupoId ? createApi(grupoId) : null), [grupoId]);
  function selecionar(id) {
    setMostrarEntrada(false);
    setSelected(id);
  }
  function salvo(atual) {
    resource.setData((lista) =>
      lista?.some((g) => g.id === atual.id)
        ? lista.map((g) => (g.id === atual.id ? atual : g))
        : [...(lista || []), atual],
    );
    selecionar(atual.id);
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="brand" to="/">
          <span className="brand-mark">
            <Football size={30} />
          </span>
          <span>
            FUT<span className="brand-light">MANAGER</span>
            <small>O JOGO COMEÇA AQUI</small>
          </span>
        </NavLink>
        <p className="nav-label">SEU FUTEBOL</p>
        <nav aria-label="Navegação principal">
          {visiveis.map(([path, label, Icon]) => (
            <NavLink
              key={path}
              to={path}
              end={path === "/"}
              className={({ isActive }) =>
                isActive ? "nav-item active" : "nav-item"
              }
            >
              <Icon size={20} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom user-info">
          <div>
            <strong>{conta.nome}</strong>
            <small>{grupo?.papel || "Minha conta"}</small>
          </div>
          <button
            type="button"
            onClick={sair}
            title="Sair da conta"
            aria-label="Sair da conta"
          >
            <LogOut size={18} /> Sair
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <div className="topbar">
          {!resource.loading && !resource.error && (
            <GroupSelector
              grupos={grupos}
              grupo={grupo}
              selecionar={selecionar}
              salvo={salvo}
            />
          )}
          <span className="topbar-tag">GESTÃO DA PELADA</span>
        </div>
        <main id="conteudo">
          <ResourceState {...resource} />
          {mostrarEntrada && grupo?.id === entrada.id && (
            <div className="notice success" role="status">
              Você está no grupo {grupo.nome} com acesso de {grupo.papel}.
            </div>
          )}
          {erro && (
            <p role="alert" className="notice error">
              {erro}
            </p>
          )}
          {!resource.loading && !resource.error && !grupo && (
            <section className="panel empty">
              <Users size={38} />
              <h2>Seu primeiro grupo</h2>
              <p>
                Use o botão + para criar um grupo ou peça um convite ao
                administrador de um grupo existente.
              </p>
              <p>{conta.email}</p>
              <button className="button secondary" onClick={resource.reload}>
                Atualizar grupos
              </button>
            </section>
          )}
          {grupo && (
            <Routes key={grupo.id}>
              <Route path="/" element={<Inicio api={api} {...permissoes} />} />
              <Route
                path="/atletas"
                element={
                  <Atletas
                    {...permissoes}
                    api={api}
                    destinos={grupos.filter(
                      (g) =>
                        g.id !== grupo.id &&
                        ["administrador", "organizador"].includes(g.papel),
                    )}
                  />
                }
              />
              {editar && (
                <Route
                  path="/organizar"
                  element={<OrganizarJogo api={api} />}
                />
              )}
              {admin && (
                <Route
                  path="/acessos"
                  element={<Acessos api={api} conta={conta} grupo={grupo} />}
                />
              )}
              <Route
                path="/times"
                element={<Times api={api} {...permissoes} />}
              />
              <Route
                path="/partidas"
                element={<Partidas api={api} {...permissoes} />}
              />
              <Route
                path="/artilharia"
                element={<Artilharia api={api} grupo={grupo} editar={editar} />}
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </main>
        <footer>
          Fut Manager <span>Feito para quem vive o futebol.</span>
        </footer>
      </div>
    </div>
  );
}
