import { useCallback, useEffect, useRef } from "react";
import { useResource } from "../hooks/useResource.js";
import { gruposApi } from "../services/api.js";
import { ResourceState } from "../components/Shared.jsx";

export default function AceitarConvite({ token, concluir }) {
  const pendente = useRef(null);
  const aceitar = useCallback(async () => {
    if (!/^[\w-]{43}$/.test(token))
      throw new Error("Convite incompleto. Peça o link ao administrador.");
    // Reutiliza o envio se o StrictMode repetir o efeito durante a montagem.
    pendente.current ??= gruposApi.aceitarConvite(token).finally(() => {
      pendente.current = null;
    });
    return pendente.current;
  }, [token]);
  const recurso = useResource(aceitar);
  useEffect(() => {
    if (recurso.data) concluir(recurso.data);
  }, [recurso.data, concluir]);
  return (
    <main className="auth-page">
      <section className="panel invite-panel">
        <p className="eyebrow">CONVITE DE GRUPO</p>
        <h1>{recurso.error ? "Não foi possível entrar" : "Entrando no grupo…"}</h1>
        <ResourceState {...recurso} />
        {recurso.error && (
          <button className="button secondary" onClick={() => concluir(null)}>
            Ir para meus grupos
          </button>
        )}
      </section>
    </main>
  );
}
