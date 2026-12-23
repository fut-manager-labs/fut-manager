# Fut Manager

O Fut Manager organiza grupos de futebol, do cadastro dos atletas à artilharia. A interface usa React e Vite. A API FastAPI e o menu de terminal compartilham as regras em Python e usam SQLAlchemy para acessar o MySQL.

**Estado em 23/12/2026** — etapas 1 a 8 implementadas. A etapa 9 está em preparação. O [guia da VPS](deploy/README.md) descreve o ambiente Docker, o teste de e-mail local e a importação do banco.

## Retomar o projeto no Windows

Se o MySQL, o ambiente virtual e as dependências já estiverem configurados, abra dois terminais PowerShell na raiz do projeto. Mantenha ambos abertos enquanto usa a aplicação.

**Terminal 1 — API**

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 — interface React**

```powershell
Set-Location frontend
npm.cmd run dev
```

Abra o [Fut Manager](http://127.0.0.1:5173/) e entre com sua conta. O [Swagger](http://127.0.0.1:8000/docs) permite testar a API. A [raiz da API](http://127.0.0.1:8000/) exibe uma mensagem em JSON. Se o Vite usar outra porta, siga o endereço indicado no terminal.

## Preparar o ambiente

Use Python 3.10 ou superior, MySQL e Node.js 22.12+ ou 24 com npm. Os comandos abaixo partem da raiz do repositório.

1. Siga a [configuração do backend](backend/README.md#preparar-o-ambiente) e preencha `backend/.env` com os dados da sua instância MySQL. Preserve o arquivo se ele já existir.
2. Escolha o procedimento para um [banco vazio](backend/README.md#banco-vazio) ou para [atualizar um banco existente](backend/README.md#atualizar-um-banco-existente). Em um ambiente já atualizado, basta conferir a estrutura com `check_db.py`.
3. Instale as dependências do frontend com `npm.cmd --prefix frontend ci`. Inicie os dois serviços conforme as instruções acima.

### Primeiro acesso e permissões

O primeiro administrador usa o código local de uso único de `backend/.env.primeiro-acesso` e uma senha de 7 a 128 caracteres. Essa conta recebe acesso aos grupos preexistentes. Mantenha o código em sigilo.

Cada usuário pode criar um grupo próprio e passa a administrá-lo. Em **Acessos**, o administrador pode gerar um link para novos participantes entrarem com permissão de consulta. Depois, pode promover uma pessoa a organizador. O convite preserva o papel de quem já participa do grupo.

Também é possível usar **Adicionar pessoa** para conceder um papel pelo e-mail de uma conta existente. Com o serviço de e-mail ativo, novos cadastros exigem um código enviado à caixa informada. As contas antigas mantêm seus dados e permissões.

| Ação dentro do grupo | Consulta | Organizador | Administrador |
| --- | :---: | :---: | :---: |
| Ver elenco, times, histórico e artilharia | Sim | Sim | Sim |
| Cadastrar e editar atletas, sortear e salvar times | — | Sim | Sim |
| Registrar e corrigir partidas e avaliações | — | Sim | Sim |
| Excluir registros, renomear o grupo e gerenciar acessos | — | — | Sim |

Uma conta pode ter papéis diferentes em cada grupo. As funções do cadastro esportivo de um atleta são independentes das permissões da conta.

## Do elenco à artilharia

1. **Atletas** — cadastre posição, nota inicial e categoria. Mensalistas aparecem em verde e avulsos em branco. Um atleta vinculado a outro grupo mantém perfis independentes. Não há controle de pagamentos.
2. **Organizar jogo** — selecione pelo menos dois goleiros. Combine a busca por nome com a categoria. A seleção permanece ao mudar os filtros. Confira as posições e os ratings antes de confirmar. Só a confirmação grava os times.
3. **Registrar partida** — após salvar os times ou pelo histórico, marque quem jogou e informe gols, assistências e avaliações opcionais. Confira o placar e se a partida vale para a classificação.
4. **Histórico de partidas** — consulte e corrija resultados. A correção preserva a elegibilidade original. Para excluir um atleta vinculado, remova primeiro as partidas e depois os times correspondentes. Essa operação apaga o histórico selecionado.
5. **Artilharia** — a classificação usa gols e, em caso de empate, vitórias. Jogadores empatados nos dois critérios compartilham a colocação. Só contam jogos válidos em que o atleta participou. O rating usado no sorteio é independente da classificação.

## Verificar alterações

Com as dependências de desenvolvimento instaladas, execute no terminal do backend, dentro de `backend/`.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

No terminal do frontend, dentro de `frontend/`, execute os testes e a compilação.

```powershell
npm.cmd test
npm.cmd run build
```

Os testes Python usam SQLite temporário. A verificação do MySQL é separada e somente para leitura. Em `backend/`, execute `.\.venv\Scripts\python.exe check_db.py`.

## Documentação

- [Backend](backend/README.md) — configuração do banco, migrações, autenticação, API e menu.
- [Frontend](frontend/README.md) — telas, navegação, filtros, sorteio, resultados e testes.
- [Planejamento](ROADMAP.md) — entregas concluídas e próximas etapas.

O código ativo fica em `backend/` e `frontend/`. A cópia antiga `backend-core/`, os arquivos de credenciais, os backups, os ambientes virtuais e os artefatos de build ficam fora do Git.
