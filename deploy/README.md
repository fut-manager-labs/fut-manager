# Implantação do Fut Manager

O Compose usa MySQL, uma API FastAPI com um worker e Caddy para servir o build do React e encaminhar `/api`. O arquivo base mantém todos os serviços sem portas publicadas. Os arquivos adicionais escolhem o acesso local ou público. Use Docker Compose v2 ou superior e execute os comandos na raiz do projeto.

## Testar no Windows

Gere senhas exclusivas para o ambiente de teste. O comando preserva a configuração existente.

```powershell
if (-not (Test-Path deploy/.env.local)) {
  .\backend\.venv\Scripts\python.exe -c "from pathlib import Path; import secrets; Path('deploy/.env.local').write_text('SITE_ADDRESS=:80\nSMTP_HOST=mailpit\nSMTP_FROM=teste@example.com\n'+''.join(k+'='+secrets.token_hex(32)+'\n' for k in ['DB_PASSWORD','MYSQL_ROOT_PASSWORD','EMAIL_SECRET']),encoding='ascii')"
}
docker compose --env-file deploy/.env.local -f compose.yaml -f compose.local.yaml -p fut-manager-teste up -d --build --wait
```

Abra [a aplicação de teste](http://127.0.0.1:8088) e [o Mailpit](http://127.0.0.1:8025). Use apenas dados fictícios. Os e-mails ficam no Mailpit. No primeiro cadastro de um banco vazio, o administrador também precisa do código de instalação disponível em `/state/primeiro-acesso` dentro do contêiner da API. Não compartilhe esse código. Em um banco já configurado, use **Criar uma conta**.

O banco Docker de teste é independente do MySQL do Windows. Para pausar apenas os contêineres de teste, execute o mesmo comando substituindo `up -d --build --wait` por `stop`.

## Antes da publicação

1. Verifique o domínio, DNS IPv4 e IPv6, firewall, espaço em disco, acesso SSH e serviços já em execução. Se houver um proxy nas portas 80 e 443, integre o site ao proxy existente em vez de iniciar outro nessas portas. O exemplo público pressupõe as portas livres.
2. Coloque a versão revisada do código no servidor. Use `umask 077`, copie `deploy/.env.example` para `deploy/.env` apenas na primeira instalação e restrinja o arquivo ao operador. Use valores distintos e aleatórios para as duas senhas do MySQL e `EMAIL_SECRET`. Gere cada um com `openssl rand -hex 32`. Não reutilize segredos do ambiente local.
3. Configure o domínio em `SITE_ADDRESS` e o remetente. O Compose público mantém a documentação da API desativada, exige cookies seguros e confirma o endereço de novos cadastros. A API confia nos cabeçalhos do proxy dentro da rede Docker. Não publique a porta 8000 nem a 3306.
4. Revise os endereços das contas antigas, especialmente administradores, antes de habilitar a recuperação. Quem controlar a caixa cadastrada poderá redefinir a senha. Convites antigos podem ser revogados e substituídos antes da divulgação.
5. Valide a configuração sem imprimir segredos e monte as imagens.

```sh
docker compose --env-file deploy/.env -f compose.yaml -f compose.public.yaml config --quiet
docker compose --env-file deploy/.env -f compose.yaml build
```

## Outlook pessoal

Use uma conta Microsoft pessoal com o endereço principal em `SMTP_FROM`. Registre um aplicativo público no Microsoft Entra com suporte a contas pessoais, permita o fluxo de cliente público e conceda a permissão delegada `SMTP.Send` do Exchange Online. Preencha `OUTLOOK_CLIENT_ID` com o ID do aplicativo. Deixe `SMTP_USER` e `SMTP_PASSWORD` vazios. O servidor é `smtp-mail.outlook.com` na porta 587 com STARTTLS.

Execute o comando abaixo no servidor e conclua a autorização diretamente na página da Microsoft indicada no terminal. Confirme o aplicativo e a permissão antes de prosseguir. Nunca compartilhe o código de dispositivo. O arquivo de autorização fica no volume privado `state`. Repita o fluxo se a autorização for revogada.

```sh
docker compose --env-file deploy/.env -f compose.yaml run --rm --no-deps api python outlook.py
```

Consulte as [configurações do Outlook.com](https://support.microsoft.com/pt-br/outlook/pop-imap-and-smtp-settings-for-outlook-com) e a [documentação do OAuth para SMTP](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth). Para um provedor SMTP convencional, remova o ID Microsoft e configure host, remetente, usuário, senha e transporte TLS conforme o provedor.

## Importar dados existentes

**Importe antes da primeira inicialização da API.** Pause gravações na origem e gere um dump atualizado do banco com `mysqldump --single-transaction --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table --default-character-set=utf8mb4`. Transfira o arquivo por SSH para uma pasta privada fora do diretório publicado. Compare o SHA-256 da origem e do destino.

```sh
sh deploy/importar.sh /caminho/privado/fut_manager.sql
docker compose --env-file deploy/.env -f compose.yaml up -d --wait
docker compose --env-file deploy/.env -f compose.yaml exec -T api python check_db.py
```

O script aceita um dump confiável da etapa 8 ou 9 em banco vazio, descarta sessões e códigos temporários no destino e prepara as 16 tabelas. Se falhar, mantenha o site fechado e investigue antes de repetir. Compare contagens de contas, permissões, atletas, grupos, times e partidas com a origem. Confirme o envio de códigos a uma caixa controlada pelo operador antes de abrir o cadastro.

## Publicação, cópias e retorno

Com contas, autorização e dados conferidos, publique apenas o Caddy. Ele solicita certificados para o domínio público. Confirme a emissão do certificado e o redirecionamento de HTTP para HTTPS.

```sh
docker compose --env-file deploy/.env -f compose.yaml -f compose.public.yaml up -d --wait
sh deploy/backup.sh
```

Teste login, troca de grupo, proibição de edição para consulta, recuperação, reinício e convite por WhatsApp em outro aparelho. Programe o backup diário em uma conta com acesso ao Docker e mantenha cópias cifradas fora da VPS. Teste a restauração em um projeto isolado antes de depender do backup. Evite comandos que removem volumes.

Em caso de falha, interrompa o acesso externo, preserve um dump do estado atual e retorne à versão revisada anterior. Se a estrutura não for compatível, restaure o dump anterior em um volume novo e valide os dados antes de redirecionar o tráfego.
