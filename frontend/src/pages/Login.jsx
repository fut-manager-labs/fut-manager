import { useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Football from "../components/Football.jsx";
import { ErrorMessage } from "../components/Shared.jsx";
import { contasApi } from "../services/api.js";

export default function Login({ primeiro = false, convite = false, emailAtivo = false, onLogin }) {
  const [cadastro, setCadastro] = useState(primeiro);
  const [recuperar, setRecuperar] = useState(false);
  const [aviso, setAviso] = useState("");
  const [solicitado, setSolicitado] = useState(false);
  const precisaCodigo = emailAtivo && (cadastro || recuperar);
  const [visivel, setVisivel] = useState(false);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  function trocarModo(criar, redefinir) {
    setCadastro(criar);
    setRecuperar(redefinir);
    setAviso("");
    setErro("");
    setVisivel(false);
    setSolicitado(false);
  }
  async function pedirCodigo(form) {
    const campo = form.elements.email;
    if (busy || !campo.reportValidity()) return;
    setBusy(true);
    setErro("");
    setAviso("");
    try {
      const resultado = await contasApi.solicitarCodigo(
        campo.value.trim(), recuperar ? "recuperacao" : "cadastro",
      );
      setSolicitado(true);
      setAviso(resultado.mensagem);
    } catch (e) {
      setErro(e.message);
    } finally {
      setBusy(false);
    }
  }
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
      if (recuperar) {
        await contasApi.redefinir(dados);
        trocarModo(false, false);
        setAviso("Senha atualizada. Entre com a nova senha.");
        return;
      }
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
            {recuperar
              ? "Redefinir minha senha"
              : primeiro
              ? "Criar conta de administrador"
              : cadastro
                ? "Criar minha conta"
                : "Entrar no Fut Manager"}
          </h2>
          <p className="hint">
            {recuperar
              ? "Solicite o código no e-mail da sua conta e escolha uma nova senha."
              : primeiro
              ? "Esta conta vai administrar os grupos já cadastrados."
              : convite
                ? "Entre ou crie sua conta para acessar o grupo do convite. Novos participantes entram com acesso de consulta."
                : cadastro
                  ? "Depois do cadastro, crie seu grupo ou solicite acesso a um administrador."
                  : "Entre para acessar seus grupos e acompanhar os jogos."}
          </p>
          <form onSubmit={enviar} key={recuperar ? "recuperar" : String(cadastro)}>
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
                  onChange={() => {
                    setSolicitado(false);
                    setAviso("");
                  }}
                  maxLength={254}
                  required
                />
              </label>
              {precisaCodigo && (
                <>
                  <button className="button secondary" type="button"
                    onClick={(event) => pedirCodigo(event.currentTarget.form)}>
                    {solicitado ? "Reenviar código" : "Enviar código por e-mail"}
                  </button>
                  <label>
                    Código do e-mail
                    <input name="codigo_email" inputMode="numeric" autoComplete="one-time-code"
                      required pattern="[0-9]{8}" maxLength={8} placeholder="8 dígitos" />
                  </label>
                </>
              )}
              {aviso && <div role="status" className="notice success">{aviso}</div>}
              <label>
                {recuperar ? "Nova senha" : "Senha"}
                <span className="password-field">
                  <input
                    type={visivel ? "text" : "password"}
                    name="senha"
                    autoComplete={
                      cadastro || recuperar ? "new-password" : "current-password"
                    }
                    minLength={cadastro || recuperar ? 7 : 1}
                    maxLength={128}
                    placeholder={cadastro || recuperar ? "Pelo menos 7 caracteres" : ""}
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
                    Use o código gerado pelo servidor na instalação do Fut Manager.
                  </small>
                </>
              )}
              <ErrorMessage>{erro}</ErrorMessage>
              <button className="button" type="submit">
                {busy ? "Aguarde…" : recuperar ? "Salvar nova senha" : cadastro ? "Criar conta" : "Entrar"}{" "}
                <ArrowRight size={17} />
              </button>
            </fieldset>
          </form>
          {emailAtivo && !cadastro && !recuperar && (
            <button type="button" className="auth-toggle" disabled={busy}
              onClick={() => trocarModo(false, true)}>
              Esqueci minha senha
            </button>
          )}
          {!primeiro && (
            <button
              type="button"
              className="auth-toggle"
              disabled={busy}
              onClick={() => trocarModo(!cadastro && !recuperar, false)}
            >
              {recuperar ? "Voltar ao login" : cadastro ? "Já tenho conta. Entrar" : "Criar uma conta"}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
