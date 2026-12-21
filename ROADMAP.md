# Planejamento do Fut Manager

**Atualizado em 21/12/2026.** As etapas 1 a 7 estão implementadas. A próxima entrega é o convite por link, seguida da preparação da VPS.

| Etapa | Entrega | Estado |
| --- | --- | --- |
| 1 e 2 | Interface, atletas, confirmação do sorteio e histórico | Concluídas |
| 3 | Separação por grupo de futebol | Concluída |
| 4 | Contas e permissões por grupo | Concluída |
| 5 | Mensalistas e avulsos | Concluída |
| 6 | Participação, placar, gols, assistências e avaliações | Concluída |
| 7 | Artilharia por gols e vitórias | Concluída |
| 8 | Convites por link | Próxima |
| 9 | Deploy na VPS | Planejada |

A [documentação principal](README.md) reúne os comandos de inicialização e testes.

## Etapas 1 e 2 — implementadas

- Posição exibida na prévia, na confirmação e na consulta de times.
- Goleiros no início da lista em cada time, sem alterar a composição sorteada.
- Botão de cadastro ao lado da pesquisa e dos filtros, com formulário próximo à lista.
- Símbolo de bola de futebol no logotipo e na ilustração da página inicial.
- Edição de nome, posição e função pela interface, preservando rating e nota inicial.
- Exclusão individual com confirmação, proteção contra cliques repetidos durante o envio
  e exibição dos bloqueios de vínculo definidos pelo backend.

As posições exibidas são as atuais do cadastro. Não há ainda uma fotografia histórica
da posição na data de cada sorteio. Nenhuma migração de banco é necessária nesta etapa.

### Histórico de partidas — implementado

- Navegação para o histórico, com datas, placares, participantes e avaliações.
- Exclusão de partidas com confirmação e recálculo de ratings pelo backend existente.
- Exclusão de times sem partidas vinculadas, preservando os atletas.
- Orientação do fluxo partidas → times → atletas, sem exclusões automáticas em cascata.
- Registro de resultados e avaliações disponível na etapa 6.

## Etapa 3 — grupos de futebol implementados

- O seletor permite criar, renomear e alternar entre grupos. O grupo inicial é **Futebol da semana**.
- A API separa elencos, sorteios, times, partidas e avaliações. A troca de grupo descarta prévias e formulários em aberto.
- Em **Atletas**, vincule um jogador a outro grupo. O novo perfil recebe o nome e a posição atual, começa sem função e permite escolher uma nota inicial. Cada grupo mantém seu próprio rating e histórico.
- Os jogos anteriores à migração continuam no histórico com `vale_pontos=false`. As avaliações e os ratings foram preservados.

## Etapa 4 — contas, login e permissões implementados

- Contas separadas dos perfis de atleta, com cadastro, login, sessão de 12 horas e logout.
- O código local de uso único permite que o primeiro administrador assuma os grupos existentes.
- Cada conta pode criar grupos próprios e ter permissões diferentes nos demais grupos.
- Administradores podem conceder, editar e remover acessos. Organizadores podem cadastrar e editar atletas, sortear times e registrar partidas e avaliações. O perfil de consulta vê os dados esportivos.
- O backend valida as permissões e o React exibe as ações do papel atual.

## Etapa 5 — mensalistas e avulsos implementados

- Cada atleta tem uma categoria por grupo. Quem paga por mês é mensalista e quem paga por jogo é avulso. O sistema não registra pagamentos.
- O cadastro, a edição e o vínculo com outro grupo permitem escolher a categoria. Os registros anteriores começam como avulsos.
- Em **Atletas** e **Organizar jogo**, os filtros **Todos**, **Mensalistas** e **Avulsos** funcionam junto com a pesquisa por nome. Mensalistas aparecem em verde e avulsos em branco.
- No sorteio, selecionar todos afeta apenas os resultados visíveis. As demais seleções são preservadas. A categoria não muda o cálculo de equilíbrio.

## Etapa 6 — registro completo das partidas implementado

- A prévia e a confirmação exibem posição e rating individual. A escalação segue a ordem goleiro, zagueiro, lateral, meio-campo, atacante e linha.
- Em **Registrar partida**, selecione a data e os times, confira quem jogou e informe gols, assistências e avaliações opcionais. O placar é calculado com os gols individuais e os gols sem autor.
- Administradores e organizadores podem registrar e corrigir resultados. Apenas administradores podem excluir partidas.
- A opção de valer pontos é definida no cadastro. A correção mantém a mesma elegibilidade, inclusive para os jogos históricos.
- A artilharia usa a participação efetiva de cada atleta por partida.

## Etapa 7 — artilharia por grupo implementada

- A tabela mostra colocação, atleta, gols, jogos e vitórias. Mais gols garantem a melhor classificação. Se os gols forem iguais, quem tiver mais vitórias fica à frente.
- Atletas empatados nos dois critérios compartilham a colocação. O número de jogos é informativo. A ordem alfabética organiza a exibição de empates.
- Só contam partidas válidas do grupo em que o atleta entrou em campo. Quem ainda não participou tem os totais zerados e fica sem colocação.
- Gols sem autor influenciam o placar e as vitórias, sem crédito individual. A classificação é recalculada a cada consulta, inclusive depois de correções e exclusões.

## Etapa 8 — convites por link para entrar em um grupo

Hoje, o administrador adiciona uma conta pelo e-mail em **Acessos**. O convite por link está planejado para complementar esse fluxo.

- Na aba **Acessos**, o administrador poderá gerar um link para o grupo selecionado e copiá-lo para compartilhar pelo WhatsApp.
- Quem abrir o convite poderá criar uma conta ou entrar com uma conta existente. Após a autenticação, entrará automaticamente no grupo com permissão de **consulta**.
- O administrador poderá promover a pessoa a **organizador** pela aba **Acessos**.
- Se a pessoa já fizer parte do grupo, abrir o link novamente preservará sua permissão atual e não criará um vínculo duplicado.
- O convite dará acesso apenas ao grupo indicado. O administrador poderá revogar o link para impedir novas entradas.

Para validar a entrega, testar o primeiro cadastro pelo link, o login de uma conta existente, a reabertura por um organizador e o uso de um link revogado. Confirmar que o convite não concede acesso a outros grupos.

## Etapa 9 — deploy na VPS

Configurar verificação de e-mail, recuperação de senha, limites de tentativas, domínio, HTTPS,
proxy do frontend/API, credenciais de produção, banco e backups. Validar restauração,
reinício dos serviços e controle de acesso antes de disponibilizar o endereço público.
