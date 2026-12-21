import { useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Football from "../components/Football.jsx";
import { ErrorMessage } from "../components/Shared.jsx";
import { contasApi } from "../services/api.js";

export default function Login({ primeiro = false, convite = false, onLogin }) {
  const [cadastro, setCadastro] = useState(primeiro);
  const [visivel, setVisivel] = useState(false);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  async function enviar(event) {
    event.preventDefault();
    if (busy) return;
    const dados = Object.fromEntries(new FormData(event.currentTarget));
    if (cadastro && (!dados.nome.trim() || Array.from(dados.senha.trim()).length < 7)) {
      setErro("Informe seu nome e uma senha com pelo menos 7 caracteres.");
      return;
    }
    setErro("");
    setBusy(true);
    try {
      const conta = await (cadastro
        ? contasApi.cadastrar(dados)
        : contasApi.entrar(dados));
      onLogin(conta);
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-hero">
          <div className="brand">
            <span className="brand-mark">
              <Football size={30} />
            </span>
            <span>
              FUT<span className="brand-light">MANAGER</span>
            </span>
          </div>
          <h1>
            Seu futebol,
            <br />
            <span>bem organizado.</span>
          </h1>
          <div className="auth-field" aria-hidden="true">
            <i />
            <Football size={62} />
          </div>
        </div>
        <div className="auth-form">
          <p className="eyebrow">
            {primeiro ? "PRIMEIRO ACESSO" : convite ? "CONVITE DE GRUPO" : "MINHA CONTA"}
          </p>
          <h2>
            {primeiro
              ? "Criar conta de administrador"
              : cadastro
                ? "Criar minha conta"
                : "Entrar no Fut Manager"}
          </h2>
          <p className="hint">
            {primeiro
              ? "Esta conta vai administrar os grupos já cadastrados."
              : convite
                ? "Entre ou crie sua conta para acessar o grupo do convite. Novos participantes entram com acesso de consulta."
                : cadastro
                  ? "Depois do cadastro, crie seu grupo ou solicite acesso a um administrador."
                  : "Entre para acessar seus grupos e acompanhar os jogos."}
          </p>
          <form onSubmit={enviar} key={String(cadastro)}>
            <fieldset disabled={busy}>
              {cadastro && (
                <label>
                  Nome
                  <input
                    name="nome"
                    autoComplete="name"
                    maxLength={100}
                    required
                  />
                </label>
              )}
              <label>
                E-mail
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  maxLength={254}
                  required
                />
              </label>
              <label>
                Senha
                <span className="password-field">
                  <input
                    type={visivel ? "text" : "password"}
                    name="senha"
                    autoComplete={
                      cadastro ? "new-password" : "current-password"
                    }
                    minLength={cadastro ? 7 : 1}
                    maxLength={128}
                    placeholder={cadastro ? "Pelo menos 7 caracteres" : ""}
                    required
                  />
                  <button
                    type="button"
                    aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setVisivel(!visivel)}
                  >
                    {visivel ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </span>
              </label>
              {primeiro && (
                <>
                  <label>
                    Código de primeiro acesso
                    <input name="codigo" autoComplete="off" required />
                  </label>
                  <small>
                    Copie o código do arquivo{" "}
                    <code>backend/.env.primeiro-acesso</code> na pasta do
                    projeto.
                  </small>
                </>
              )}
              <ErrorMessage>{erro}</ErrorMessage>
              <button className="button" type="submit">
                {busy ? "Aguarde…" : cadastro ? "Criar conta" : "Entrar"}{" "}
                <ArrowRight size={17} />
              </button>
            </fieldset>
          </form>
          {!primeiro && (
            <button
              type="button"
              className="auth-toggle"
              disabled={busy}
              onClick={() => {
                setCadastro(!cadastro);
                setErro("");
                setVisivel(false);
              }}
            >
              {cadastro ? "Já tenho conta. Entrar" : "Criar uma conta"}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
