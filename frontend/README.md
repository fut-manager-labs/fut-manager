# Fut Manager — frontend React

O React exibe os dados do grupo selecionado. A API valida as permissões em cada operação. Veja a [tabela de permissões](../README.md#primeiro-acesso-e-permissões).

| Rota | Tela | O que fazer |
| --- | --- | --- |
| `/` | Início | Consultar o resumo do grupo e abrir as principais telas |
| `/atletas` | Atletas | Buscar, cadastrar, editar, vincular ou excluir atletas |
| `/organizar` | Organizar jogo | Selecionar participantes, sortear e confirmar times como organizador ou administrador |
| `/times` | Times salvos | Consultar elencos, posições e notas |
| `/partidas` | Histórico de partidas | Consultar partidas, registrar resultados ou corrigir estatísticas |
| `/artilharia` | Artilharia | Conferir a classificação por gols e vitórias |
| `/acessos` | Acessos | Gerenciar as permissões como administrador do grupo |
| `/convite#…` | Convite | Entrar no grupo após autenticação |

## Registrar uma partida

1. Após confirmar o sorteio, clique em **Registrar partida** para abrir os dois times. Pelo histórico, use o mesmo botão e selecione os times salvos.
2. Marque quem entrou em campo e informe gols, assistências e notas opcionais de 0 a 10. Lance gols contra no campo de gols sem autor do time beneficiado.
3. Confira o placar e se o jogo vale pontos. Use **Conferir resultado** e **Confirmar e salvar**.

O lápis no histórico permite corrigir os dados e mantém a elegibilidade original. Ao retirar um participante avaliado, sua avaliação é removida do cálculo do rating.

## Mensalistas e avulsos

Na tela **Atletas**, escolha a categoria ao cadastrar, editar ou vincular o atleta a outro grupo. Mensalistas aparecem em verde e avulsos em branco. A categoria identifica a forma de participação e não registra valores ou pagamentos.

Nas telas **Atletas** e **Organizar jogo**, escolha **Todos**, **Mensalistas** ou **Avulsos** e digite parte do nome, com ou sem acentos. No elenco, use também o filtro por posição. Para montar o jogo, você pode selecionar todos os mensalistas filtrados, trocar para avulsos e marcar os convidados da semana. O resumo conta os participantes de ambas as categorias, inclusive os ocultos pelo filtro.

## Artilharia

Abra **Artilharia** para consultar os gols, jogos e vitórias do grupo selecionado. A busca por nome mantém a classificação original. O botão **Atualizar** recarrega os dados após uma alteração feita por outro usuário. Gols definem a ordem e vitórias resolvem empates. Se os dois totais forem iguais, os atletas compartilham a posição.

## Histórico e remoção de vínculos

- Acesse **Histórico de partidas** para ver os jogos mais recentes primeiro.
- **Ver detalhes** carrega os times e participantes do jogo e exibe suas avaliações.
- Para administradores, o botão de exclusão identifica a partida e pede confirmação. Ao confirmar,
  o backend remove a partida, placares e avaliações e recalcula os ratings.
- Times, integrantes e atletas são preservados após excluir uma partida.
- Para liberar a exclusão de um atleta, exclua todas as partidas dos times envolvidos,
  depois exclua os times correspondentes em **Times salvos**, e finalmente exclua
  o atleta em **Atletas**. Se houver outros vínculos, o backend continuará bloqueando.
- Excluir time também exige confirmação e preserva os atletas. Um time ainda ligado
  a outra partida não pode ser excluído. A interface apresenta o motivo do bloqueio.
- Não há exclusões em cascata nem exclusão automática de partidas ao excluir times.
- Erros preservam o registro na tela. As listas são recarregadas após sucesso.

## Grupos de futebol

1. No topo, use o lápis para renomear o grupo **Futebol da semana** ou escolha **Novo grupo** para abrir um elenco vazio.
2. Para reaproveitar um atleta, volte ao grupo de origem. Em **Atletas**, use o ícone de pessoa com **+**, escolha o destino e confirme a nota inicial. A posição é copiada e as alterações seguintes são independentes.
3. Troque de grupo pelo seletor. O navegador lembra a última seleção ao recarregar. Cada aba mantém seu próprio grupo enquanto estiver aberta. A troca descarta formulários e prévias pendentes.
4. Confira a indicação **Histórica · sem pontuação** nas partidas anteriores à migração. Elas ainda contribuem para o rating de habilidade.

## Contas

O primeiro acesso exige o código local da [migração de contas](../backend/README.md#contas-e-permissões). As contas seguintes podem ser criadas na tela de login. O administrador concede, altera e remove permissões em **Acessos** no grupo selecionado. Cada conta só vê os próprios grupos. O mesmo usuário pode ter papéis diferentes em cada grupo.

O botão **Sair** encerra a sessão. O navegador guarda o último grupo por conta. O cookie de sessão é gerenciado pela API, sem salvar senhas ou tokens no armazenamento local.

## Verificação de e-mail e senha

Quando o servidor habilita o serviço de e-mail, o cadastro oferece **Enviar código por e-mail**. Digite os oito números recebidos e conclua o cadastro na mesma aba para preservar um convite pendente. O reenvio substitui o código anterior.

Em **Esqueci minha senha**, informe o endereço cadastrado, solicite o código e escolha a nova senha. Entre novamente após a alteração. O ambiente Docker de teste recebe as mensagens no [Mailpit local](http://127.0.0.1:8025/).

## Convites por link

1. Como administrador, selecione o grupo e abra **Acessos → Gerar link → Criar convite**.
2. Clique em **Copiar link** ou copie o texto do campo. O link completo aparece somente na tela que o gerou. Quem tiver o link poderá entrar até que você o substitua ou revogue.
3. Para testar em `127.0.0.1`, cole o link em uma janela anônima no mesmo computador. Entre com outra conta ou crie uma. O painel abre no grupo do convite, com acesso de consulta para novos participantes.
4. Na janela do administrador, atualize a lista de acessos. Edite o papel do participante se ele for organizar jogos. Reabrir o link mantém essa permissão.
5. Use **Revogar link** para impedir novas entradas. Para retirar um membro que conhece o convite, revogue ou substitua o link e depois remova o acesso individual.

Para compartilhar pelo WhatsApp com pessoas em outros aparelhos, gere o convite usando o endereço público da aplicação após o deploy. A rota `/convite` precisa servir o `index.html` do React. O envio da mensagem fica a cargo do administrador.

## Executar no Windows

Siga o [guia de configuração](../README.md#preparar-o-ambiente) e inicie a API. Use Node.js 22.12+ ou 24 com npm. Na primeira instalação ou ao atualizar o arquivo de dependências, execute `npm.cmd ci` dentro de `frontend/`. Para iniciar a interface a partir da raiz do repositório, use outro terminal PowerShell.

```powershell
Set-Location frontend
npm.cmd run dev
```

Abra a URL indicada pelo Vite, normalmente [http://127.0.0.1:5173](http://127.0.0.1:5173). O proxy de desenvolvimento encaminha `/api/*` para `http://127.0.0.1:8000` e remove o prefixo `/api`. Mantenha as requisições e o login na mesma origem.

## Fluxo de confirmação

1. Selecione atletas, incluindo pelo menos dois goleiros, e nomeie os times.
2. **Sortear times** solicita uma prévia, sem gravações.
3. Confira a posição e o rating de cada atleta, os totais, as médias e a diferença entre os times. A ordem é goleiro, zagueiro, lateral, meio-campo, atacante e linha.
4. **Sortear novamente** ou **Descartar** não salva dados.
5. **Confirmar e salvar times** envia os nomes e IDs exibidos para validação e gravação
   em uma única transação. O servidor não executa outro sorteio.

A seleção e os nomes ficam bloqueados enquanto há uma prévia, para não confirmar
uma composição diferente da exibida. Descarte a prévia para alterar participantes.
Atualizar ou sair da página descarta a prévia não confirmada.
O botão bloqueia envios repetidos durante a confirmação e desaparece após o sucesso.
Não há repetição automática de POSTs. Se a resposta se perder depois de uma gravação,
confira **Times salvos** antes de reenviar. A API ainda não oferece idempotência
persistente entre requisições ou abas diferentes.

## Organização

- `src/App.jsx` define rotas, sessão, grupo ativo e permissões da interface.
- `src/pages/` reúne as telas e `src/components/` contém os componentes compartilhados.
- `src/services/api.js` concentra as chamadas HTTP e o tratamento de erros.
- `src/hooks/` reúne as funções React de carregamento de dados.
- `src/styles.css`, `src/partidas.css` e `src/artilharia.css` definem a apresentação das telas.
- `src/test/` contém os testes de interface com Vitest e Testing Library.

## Verificar

Execute dentro de `frontend/`.

```powershell
npm.cmd test
npm.cmd run build
```

O build gera `dist/`. Versione `package-lock.json` e mantenha dependências instaladas, caches e arquivos gerados fora do Git. Use `npm.cmd run preview` para inspecionar o build localmente.

Na VPS, encaminhe `/api/` para o backend removendo o prefixo e configure o servidor para entregar `index.html` ao abrir uma rota do React diretamente. A variável `VITE_API_URL` altera a base da API no build. O padrão é `/api`. Mantenha as credenciais exclusivamente no backend.
