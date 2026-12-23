# Fut Manager — backend

A API FastAPI e o menu de terminal usam as regras de `futebol.py` e `contas.py`. O SQLAlchemy mapeia 16 tabelas no MySQL. Para iniciar um ambiente já configurado, consulte o [guia de retomada](../README.md#retomar-o-projeto-no-windows).

## Preparar o ambiente

Use Python 3.10 ou superior e MySQL. Abra o PowerShell na raiz do projeto.

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Preencha `DB_USER` e `DB_PASSWORD` em `.env`. Coloque senhas com espaços ou `#` entre aspas. Confira `DB_HOST=localhost`, `DB_PORT=3306` e `DB_NAME=fut_manager`. Variáveis de ambiente prevalecem sobre o arquivo. Mantenha as credenciais e o código de primeiro acesso fora do Git.

Execute os comandos seguintes dentro de `backend/`. Escolha apenas o procedimento correspondente ao estado do banco. Se já estiver atualizado, vá direto à [verificação](#conferir-conexão-e-estrutura).

## Banco vazio

Crie no MySQL um banco vazio com o nome configurado e o conjunto de caracteres `utf8mb4`. Por exemplo, para o nome padrão, execute no cliente MySQL.

```sql
CREATE DATABASE fut_manager CHARACTER SET utf8mb4;
```

Confira o banco de destino e use o PowerShell para criar as tabelas, o grupo inicial, as posições e as funções. O código interrompe a execução se encontrar tabelas. Use o ID 1 para Goleiro e 6 para Linha, conforme as regras do sorteio e do cadastro.

```powershell
@"
from sqlalchemy import inspect
from db import Base, engine
from models import FootballGroup, Position, Role
from migrate_accounts import migrate

if inspect(engine).get_table_names():
    raise SystemExit("O banco precisa estar vazio.")

Base.metadata.create_all(engine)
with engine.begin() as conn:
    conn.execute(FootballGroup.__table__.insert(), {"id": 1, "name": "Futebol da semana"})
    posicoes = ["Goleiro", "Zagueiro", "Atacante", "Lateral", "Meio-campo", "Linha"]
    funcoes = ["Administrador", "Organizador", "Jogador"]
    conn.execute(Position.__table__.insert(), [
        {"id": i, "position_title": nome} for i, nome in enumerate(posicoes, 1)
    ])
    conn.execute(Role.__table__.insert(), [
        {"id": i, "role_name": nome} for i, nome in enumerate(funcoes, 1)
    ])
migrate(engine)
"@ | .\.venv\Scripts\python.exe -
.\.venv\Scripts\python.exe check_db.py
```

Após a verificação, inicie a API e a interface e use o [código de primeiro acesso](#contas-e-permissões) para cadastrar o administrador.

## Atualizar um banco existente

Este procedimento pressupõe as tabelas esportivas originais. Faça backup, pause as gravações e confirme o banco de destino. Aplique as migrações pendentes na ordem abaixo. Se algum comando falhar, investigue antes de continuar. Verifique a estrutura completa ao final.

```powershell
.\.venv\Scripts\python.exe migrate_initial_rating.py
.\.venv\Scripts\python.exe migrate_groups.py
.\.venv\Scripts\python.exe migrate_accounts.py
.\.venv\Scripts\python.exe migrate_membership.py
.\.venv\Scripts\python.exe migrate_matches.py
.\.venv\Scripts\python.exe migrate_invites.py
.\.venv\Scripts\python.exe migrate_email.py
.\.venv\Scripts\python.exe check_db.py
```

A primeira migração adiciona `users.initial_rating` e preserva as notas existentes. Atletas antigos sem nota inicial continuam com a média das avaliações. As seções seguintes descrevem o efeito das demais migrações.

## Grupos de futebol

A migração cria `football_groups` e associa os atletas, times e partidas existentes ao grupo 1, **Futebol da semana**. Cada pessoa tem uma chave interna `person_key` e um registro de atleta por grupo. Os IDs anteriores continuam válidos. O campo `counts_for_standings` vale 0 para as partidas históricas e 1 para as novas. Reexecutar a migração preserva esses valores. Os ratings continuam usando as avaliações históricas.

- `GET /grupos` lista os grupos da conta. `POST /grupos` cria e `PATCH /grupos/{ident}` renomeia com o corpo `{"nome":"Futebol de quinta"}`. Os nomes são únicos.
- Use `?grupo_id=2` nas rotas de atletas, times, partidas e avaliações. O padrão é 1. A opção **0 — Trocar grupo** no menu muda a seleção da sessão. As listas de posições e funções são comuns.
- `POST /atletas/{ident}/vinculos?grupo_id=1` recebe, por exemplo, `{"grupo_destino_id":2,"rating_inicial":7.5}`. O atleta permanece na origem. O destino começa com o mesmo nome e posição, sem função, times ou avaliações. Duplicar o vínculo retorna 409.
- A API responde com 404 para referências de outro grupo. As partidas retornam `vale_pontos`. A artilharia considera apenas jogos válidos.

## Contas e permissões

A migração adiciona `accounts`, `group_access`, `login_sessions` e `first_access`. O arquivo local `.env.primeiro-acesso` contém o código para criar o administrador dos grupos existentes. O código é invalidado no primeiro cadastro e a aplicação tenta remover o arquivo. Se ele for perdido antes do cadastro, execute a migração novamente para gerar outro. A migração não reabre o primeiro acesso após o uso.

- `GET /auth/sessao` informa a conta atual e se o primeiro cadastro está pendente.
- `POST /auth/cadastro` recebe `nome`, `email`, `senha` de 7 a 128 caracteres e, somente no primeiro acesso, `codigo`. O cadastro autentica a pessoa.
- `POST /auth/login` recebe `email` e `senha`. As senhas são armazenadas com PBKDF2-HMAC-SHA256, salt individual e 600 mil iterações. O cookie HttpOnly com SameSite Strict identifica uma sessão de 12 horas. O banco guarda apenas o hash do token. `POST /auth/logout` revoga a sessão.
- `GET /grupos` inclui o campo `papel` de cada vínculo. Quem cria um grupo recebe o papel de administrador nele.
- `GET /grupos/{grupo_id}/acessos` lista contas. `POST` no mesmo endereço recebe `email` de uma conta cadastrada e `papel`. Use `PATCH /grupos/{grupo_id}/acessos/{usuario_id}` com `papel` para alterar ou `DELETE` para revogar. Um administrador não pode alterar ou remover o próprio acesso.
- `consulta` permite leitura dos dados esportivos. `organizador` também edita e cadastra atletas, organiza times e registra jogos e avaliações. Vincular atletas exige permissão de escrita na origem e no destino. `administrador` também pode excluir registros, renomear grupos e gerir acessos.
- A API responde com 401 para sessão ausente ou expirada, 403 para papel insuficiente e 404 para grupo sem vínculo. O menu exige login e consulta o papel antes de executar cada opção.

Use o proxy do Vite em desenvolvimento e faça as chamadas de escrita na mesma origem. No Swagger, autentique-se com `POST /auth/login` antes de usar as rotas protegidas. O Compose de produção desativa a documentação pública.

## Verificação e recuperação

Na atualização da etapa 8, faça backup, execute `migrate_email.py` e confira o banco. A tabela `email_challenges` contém um resumo autenticado do código por endereço e finalidade, com validade de 15 minutos, cinco erros permitidos e uso único. O reenvio substitui o código anterior.

- `GET /auth/sessao` informa `email_ativo`. O desenvolvimento convencional mantém a opção desligada por padrão. O [Compose](../deploy/README.md) exige e-mail em produção.
- `POST /auth/codigo` recebe `email` e `finalidade` (`cadastro` ou `recuperacao`). A resposta 202 é genérica. O envio ocorre em segundo plano.
- Com o envio habilitado, inclua `codigo_email` no cadastro. O primeiro administrador ainda precisa do código de instalação.
- `POST /auth/redefinir` recebe `email`, `senha` e `codigo_email`. Uma troca bem-sucedida invalida todas as sessões da conta e exige novo login.

Em 15 minutos, o limite por e-mail é de 4 pedidos de código, 10 logins, 10 redefinições e 12 cadastros. O limite por IP é cinco vezes o respectivo valor. A API devolve 429 com `Retry-After`. Os contadores ficam em memória e reiniciam com o processo. Use uma instância com um worker até haver armazenamento compartilhado.

## Convites por link

A migração `migrate_invites.py` cria `group_invites` e pode ser repetida sem invalidar convites.

| Método | Rota | Comportamento |
| --- | --- | --- |
| GET | `/grupos/{grupo_id}/convite` | Administrador consulta se existe um link ativo |
| POST | `/grupos/{grupo_id}/convite` | Administrador cria ou substitui o link e recebe o token uma única vez |
| DELETE | `/grupos/{grupo_id}/convite` | Administrador revoga o link e preserva os membros |
| POST | `/convites/aceitar` | Conta autenticada envia `{"token":"…"}` e recebe o grupo com seu papel |

O frontend lê o token do fragmento da URL e o envia no corpo da requisição. A tabela guarda apenas o hash. Cada grupo tem no máximo um link ativo, reutilizável até revogação ou substituição. A API determina o grupo pelo convite e concede apenas `consulta` a novos membros. O vínculo existente é preservado. Um token desconhecido ou revogado retorna 404.

## Categorias de atletas

O campo `users.membership_type` pertence ao perfil no grupo. Os registros existentes recebem `avulso`. Repetir a migração mantém as categorias já definidas. A API retorna `categoria` nos dados de atleta e aceita `mensalista` ou `avulso` em `POST /atletas`, `PATCH /atletas/{ident}` e `POST /atletas/{ident}/vinculos`. Ao omitir o campo, o cadastro e o novo vínculo usam `avulso`, enquanto a edição preserva o valor anterior. Um mesmo atleta pode ser mensalista em um grupo e avulso em outro. Não há registro de cobranças.

## Participantes e resultados

A nova tabela `match_players` registra quem jogou por cada time, os gols e as assistências. A migração preserva os placares e o indicador de pontuação. Para jogos antigos sem lista de presença, considera os elencos originais e mantém os gols sem autor. Repetir a migração preserva as escalações já preenchidas.

Exemplo de corpo para `POST /partidas?grupo_id=1`. Use os IDs do grupo e de seus times.

```json
{
  "data": "2026-12-21", "time1_id": 1, "time2_id": 2,
  "gols1": 1, "gols2": 0, "vale_pontos": true,
  "participantes": [
    {"time_id": 1, "atleta_id": 1, "gols": 1, "nota": 8.5},
    {"time_id": 1, "atleta_id": 3, "assistencias": 1},
    {"time_id": 2, "atleta_id": 2}
  ]
}
```

O placar de cada equipe deve somar os gols individuais e os gols sem autor (`sem_autor1` e `sem_autor2`, por padrão zero). Cada gol admite no máximo uma assistência, de outro jogador. O cadastro simples sem `participantes` usa todo o elenco e deixa os gols sem autor.

Para corrigir, envie a escalação completa em `PUT /partidas/{ident}` sem o campo `vale_pontos`. Omitir a nota preserva a avaliação existente. Enviar `null` ou retirar o atleta remove sua nota e recalcula seu rating. O placar, a participação, as avaliações e os ratings são atualizados na mesma transação.

## Artilharia

`GET /artilharia?grupo_id=1` requer acesso de consulta ao grupo ou superior. Retorna `atleta_id`, `nome`, `colocacao`, `gols`, `jogos` e `vitorias`. A consulta soma os gols de cada participante e compara o placar do time com o adversário em cada partida válida. Exclui jogos históricos e atletas ausentes dos totais. Atletas sem partidas válidas aparecem no fim com `colocacao` nula e totais zerados.

A ordenação usa gols e depois vitórias, ambos em ordem decrescente. Empates compartilham a posição, por exemplo 1º, 2º, 2º e 4º. Correções e exclusões entram na consulta seguinte. Nenhuma migração adicional é necessária após a etapa 6.

## API FastAPI

Inicie o servidor no ambiente virtual configurado.

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Abra `http://127.0.0.1:8000/docs`. Mantenha o servidor rodando para usar a API. `Ctrl+C` encerra. O modo `--reload` é para desenvolvimento local.

- `GET /`: resposta inicial da API.
- `GET /atletas`: lista os atletas por ID, com categoria, posição, função, posição anterior, rating geral, rating inicial e data de cadastro. Retorna `200` e uma lista (vazia quando não há atletas). Notas são exibidas com uma casa decimal, mantendo a precisão armazenada. Dados antigos sem nota são retornados como `null`.
- `POST /atletas`: cadastra e retorna o atleta com status `201`. Usa a mesma operação de `futebol.py` que o menu. O nome é normalizado para maiúsculas. A posição `0` seleciona Linha (ID 6). A função fica sem definição. O rating geral começa com a nota inicial.

Exemplo de corpo do POST no Swagger, em **Try it out → Execute**:

```json
{
  "nome": "Gabriel",
  "posicao_id": 1,
  "rating_inicial": 8.5
}
```

O nome deve ter entre 1 e 100 caracteres úteis, a posição precisa existir e a nota deve ser finita de 0 a 10. Campos extras são rejeitados. O cliente não define diretamente o rating calculado. Dados inválidos retornam `422`. Falhas no banco retornam `503`, sem detalhes de credenciais. Executar o POST no Swagger grava no banco configurado no `.env`.

As rotas esportivas usam o grupo selecionado em `?grupo_id=`.

| Método | Rota | Operação |
| --- | --- | --- |
| GET | `/atletas/{ident}` | Consultar um atleta |
| PATCH | `/atletas/{ident}` | Editar nome, posição, função ou categoria |
| DELETE | `/atletas/{ident}` | Excluir atleta livre de vínculos (204) |
| POST | `/atletas/exclusao` | Excluir vários atletas, com resultado por ID |
| GET | `/posicoes` | Consultar posições |
| GET | `/funcoes` | Consultar funções |
| POST | `/times/sorteio` | Gerar prévia de dois times, sem salvar (200) |
| POST | `/times/confirmacao` | Confirmar e salvar a composição exibida (201) |
| GET | `/times` | Listar todos os times e integrantes |
| GET | `/times/{ident}` | Consultar um time |
| DELETE | `/times/{ident}` | Excluir time sem partidas. Preserva atletas |
| POST | `/partidas` | Registrar data e placar entre dois times (201) |
| GET | `/partidas` | Listar partidas, placares e avaliações |
| GET | `/partidas/{ident}` | Consultar uma partida |
| PUT | `/partidas/{ident}` | Corrigir uma partida e suas estatísticas |
| DELETE | `/partidas/{ident}` | Excluir partida, placares e avaliações. Recalcular ratings |
| GET | `/partidas/{ident}/times` | Consultar somente os times e participantes dessa partida |
| PUT | `/partidas/{partida_id}/avaliacoes/{atleta_id}` | Criar ou corrigir uma avaliação e retornar o atleta com a média atualizada |

Exemplos de corpos JSON (substitua os IDs pelos registros retornados pela sua API):

```json
{"nome": "Gabriel", "posicao_id": 6, "funcao_id": 1, "categoria": "mensalista"}
```

O PATCH aceita qualquer subconjunto desses campos. Campos omitidos são preservados. `funcao_id: null` remove a função. Nome, posição e categoria não aceitam `null`. Não permite editar diretamente rating ou nota inicial.

```json
{"ids": [3, 5, 8]}
```

A exclusão múltipla processa cada ID uma vez e pode ter sucesso parcial, como no menu. O pedido é a confirmação da operação. O Swagger não pede confirmação adicional.

`DELETE /times/{ident}` remove o time e seus registros em `team_players`, preservando atletas. Se o time estiver ligado a qualquer partida, retorna `409`. Exclua as partidas correspondentes primeiro.

`DELETE /partidas/{ident}` remove a partida, seus registros em `match_teams` e `match_players` e suas avaliações. Recalcula o rating dos atletas avaliados usando a nota inicial e as partidas restantes. Sem avaliações restantes, volta à nota inicial. Sem nota inicial nem avaliações, fica `null`. Times, integrantes e atletas são preservados. A exclusão e os recálculos usam uma única transação. Ambas as rotas retornam `204` sem corpo no sucesso e `404` para ID inexistente.

```json
{"atleta_ids": [1, 2, 3, 4], "nomes": ["Azul", "Branco"]}
```

O sorteio exige os IDs explícitos dos participantes, sem duplicatas, incluindo pelo menos dois goleiros. Retorna uma prévia dos dois times com integrantes, totais, médias e diferença de ratings, sem IDs de times e sem gravações. Para atletas sem rating, a resposta informa quais receberam a referência temporária 5.0.

Para salvar a composição exibida, envie os nomes e IDs retornados para `POST /times/confirmacao`:

```json
{"confirmado": true, "times": [{"nome": "Azul", "atleta_ids": [1, 3]}, {"nome": "Branco", "atleta_ids": [2, 4]}]}
```

O backend revalida os times e salva ambos em uma transação, sem realizar outro sorteio. Cada time precisa ter goleiro, os IDs não podem se repetir e a diferença de tamanho é de no máximo um atleta. Falhas desfazem toda a gravação. A rota retorna 201 com os times e seus IDs.

Os integrantes da prévia, confirmação e consultas de times incluem `posicao_id` e
`posicao`, além de `id`, `nome` e `rating`. A ordem é goleiro, zagueiro, lateral, meio-campo, atacante e linha. A posição
é a atual do cadastro, incluindo alterações posteriores ao sorteio. Não há snapshot
histórico de posições. Atletas antigos sem posição são representados por `null` e
"Sem posição selecionada". A composição dos times não é alterada pela ordenação.

**Mudança de contrato:** `/times/sorteio` passou de 201 com gravação para 200 sem gravação. Clientes anteriores precisam enviar a confirmação para obter os IDs persistidos. O menu também apresenta a prévia e pede confirmação antes de salvar. Confirmações HTTP distintas não são deduplicadas automaticamente. Confira os times salvos antes de reenviar uma confirmação cuja resposta se perdeu.

```json
{"time1_id": 1, "time2_id": 2, "gols1": 2, "gols2": 1, "data": "2026-10-19"}
```

Na API, use a data ISO `AAAA-MM-DD`. No menu, continua `DD/MM/AAAA`. O histórico da API exibe somente a data.

```json
{"nota": 8.5}
```

Use esse último corpo no PUT da avaliação, preenchendo os IDs da partida e do atleta nos parâmetros da rota. Repetir o PUT corrige a avaliação existente. Não cria uma segunda nota. A resposta inclui o rating geral recalculado com a nota inicial.

Referências e registros inexistentes retornam `404` nas novas rotas. Exclusão de atleta vinculado retorna `409`. Dados inválidos retornam `422`. O POST de cadastro mantém `422` para posição inexistente. Falhas de banco retornam `503` sem credenciais. Na exclusão múltipla a falha fica no resultado individual. Todas as operações de gravação no Swagger afetam o banco configurado no `.env`.

## Operações do menu

Execute `.\.venv\Scripts\python.exe menu.py` e entre com uma conta cadastrada. A opção **0 — Trocar grupo** lista os grupos acessíveis.

A opção **11 — Pesquisar atleta por ID** consulta um atleta e mostra seus dados (nome, posição atual e anterior, função, nota geral, habilidade inicial e data de cadastro). `0` cancela. Um ID inexistente apresenta uma mensagem sem encerrar o programa. Na API, a mesma consulta é `GET /atletas/{ident}`. Preencha o ID no Swagger em **Try it out**.

As opções **12 — Excluir time** e **13 — Excluir partida** mostram os registros, pedem um ID (`0` cancela) e solicitam confirmação. As regras são as mesmas das rotas DELETE descritas acima. **14 — Sair** é a última opção.

- Cadastro: nome, posição e habilidade inicial obrigatória de 0 a 10. A nota inicial fica em `users.initial_rating`, e `users.rating` começa com o mesmo valor. A listagem mostra ambas. Use a edição para atribuir uma função.
- Exclusão: aceita um ID ou vários separados por vírgula (ex.: `3, 5, 8`). `0` cancela. Mostra os selecionados e pede uma única confirmação. IDs repetidos são processados uma vez e inexistentes são ignorados. Exclui individualmente os atletas livres e informa os bloqueados por vínculos com times ou avaliações. Uma falha não desfaz exclusões anteriores já confirmadas. Não apaga histórico em cascata.
- Edição de atleta: altera categoria, nome, posição e função consultando `positions` e `roles`. Ao mudar de posição, a anterior vai para `last_position_id`.
- Sorteio: permite informar IDs dos participantes ou selecionar todos. Busca a menor diferença possível entre as somas dos ratings, usando os valores arredondados a uma casa decimal. Exige ao menos um goleiro em cada time e diferença máxima de um atleta. Todos os participantes são incluídos, inclusive goleiros extras. Entre soluções ótimas há escolha aleatória, sem garantia de distribuição uniforme. Para atletas antigos sem rating, usa 5.0 apenas no cálculo e informa os nomes no resultado, sem alterar o cadastro. O menu mostra soma, média e diferença dos ratings no momento do sorteio. Somente após confirmação explícita, salva `teams` e `team_players` juntos. Cada confirmação cria novos times. Times existentes não são sobrescritos. Equilíbrio exato nem sempre é possível, e a soma dos ratings é apenas uma estimativa de força.
- Consulta de times: mostra os IDs e os atletas de cada time.
- Registro de partida: seleciona dois times diferentes, placar e data no formato `DD/MM/AAAA`. O campo TIMESTAMP existente recebe a data, que é mostrada também no menu. Salva `match_history`, `match_teams` e `match_players` juntos. Bloqueia times vazios e participantes presentes nos dois times.
- Avaliação: aceita notas finitas de 0 a 10 apenas para participantes da partida e permite avaliar outros jogadores sem selecionar a partida novamente. Uma nova avaliação para o mesmo atleta e partida corrige a nota existente. `users.rating = (initial_rating + soma das notas por partida) / (1 + número de partidas avaliadas)`. A nota inicial conta uma vez. Atletas antigos sem nota inicial continuam com a média apenas das partidas. As notas são exibidas com uma casa decimal, preservando a precisão armazenada. O sorteio usa o rating geral atual, incluindo as avaliações mais recentes.
- Histórico: consulta partidas, placares e avaliações.
- Posições e funções: consulta os dados existentes. O menu não cria nem remove essas referências.

As gravações usam transações. Uma falha desfaz a operação. A API e o menu usam o esquema já configurado. Times salvos preservam sua composição, sem edição de membros pelo menu.

Para testar o fluxo: cadastre atletas, sorteie dois times, confirme a gravação (anote os IDs), registre uma partida entre esses times, avalie um participante e consulte a listagem e o histórico. Reinicie o menu para conferir a persistência. Esses passos gravam dados no banco configurado.

## Conferir conexão e estrutura

```powershell
.\.venv\Scripts\python.exe check_db.py
```

O comando executa `SELECT 1`, consulta `SELECT DATABASE()` e inspeciona as 16 tabelas mapeadas. Verifica colunas, tipos, nulabilidade, valores padrão, autoincremento e chaves primárias e estrangeiras. Aceita tabelas extras e relata colunas extras nas tabelas mapeadas. Retorna código `0` no sucesso ou `1` para falhas e divergências. A verificação é somente leitura.

## Testes sem MySQL

Com as dependências de desenvolvimento instaladas, execute a suíte com bancos SQLite temporários.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
