import { useState } from "react";
import { Copy, Link2, Unlink } from "lucide-react";
import GroupDialog from "./GroupDialog.jsx";
import { ResourceState } from "./Shared.jsx";
import { useResource } from "../hooks/useResource.js";

export default function ConviteGrupo({ api, grupo }) {
  const recurso = useResource(api.convite);
  const ativo = recurso.data?.ativo;
  const [acao, setAcao] = useState(null);
  const [link, setLink] = useState("");
  const [aviso, setAviso] = useState("");
  const revogar = acao === "revogar";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

  async function confirmar() {
    if (revogar) {
      await api.revogarConvite();
      setLink("");
      setAviso("Convite revogado. Os participantes atuais mantêm o acesso.");
    } else {
      const { token } = await api.gerarConvite();
      setLink(`${location.origin}/convite#${token}`);
      setAviso("Copie o link agora. Ele fica visível só enquanto esta tela estiver aberta.");
    }
    recurso.setData({ ativo: !revogar });
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setAviso("Link copiado.");
    } catch {
      setAviso("Selecione o link acima e copie manualmente.");
    }
  }

  return (
    <section className="panel invite-panel" aria-label="Convite por link">
      <h2><Link2 size={21} /> Convite por link</h2>
      <ResourceState {...recurso} />
      {recurso.data && (
        <>
          <p className="hint">
            Quem tiver o link pode entrar em <strong>{grupo.nome}</strong> com
            acesso de consulta. Os membros atuais mantêm suas permissões.
          </p>
          {ativo && !link && (
            <p>Há um link ativo. Para compartilhar outro, substitua o atual.</p>
          )}
          {link && (
            <input
              aria-label="Link de convite"
              value={link}
              readOnly
              onFocus={(event) => event.target.select()}
            />
          )}
          <div className="invite-actions">
            {link && (
              <button className="button" onClick={copiar}>
                <Copy size={16} /> Copiar link
              </button>
            )}
            <button
              className={ativo ? "button secondary" : "button"}
              onClick={() => setAcao("gerar")}
            >
              {ativo ? "Substituir link" : "Gerar link"}
            </button>
            {ativo && (
              <button className="button secondary danger-text" onClick={() => setAcao("revogar")}>
                <Unlink size={16} /> Revogar link
              </button>
            )}
          </div>
          {aviso && <p role="status">{aviso}</p>}
          {local && (
            <p className="hint">
              Este endereço funciona apenas neste computador. Para convidar
              pessoas pelo WhatsApp, use o endereço publicado do Fut Manager.
            </p>
          )}
        </>
      )}
      {acao && (
        <GroupDialog
          title={revogar ? "Revogar o convite?" : ativo ? "Substituir o convite?" : "Criar um convite?"}
          action={revogar ? "Confirmar revogação" : ativo ? "Confirmar substituição" : "Criar convite"}
          onCancel={() => setAcao(null)}
          onSave={confirmar}
        >
          <p>
            {ativo
              ? "O link atual deixará de funcionar. Quem já entrou no grupo manterá o acesso."
              : "Qualquer pessoa com o link poderá consultar os dados esportivos deste grupo até você revogá-lo."}
          </p>
        </GroupDialog>
      )}
    </section>
  );
}
