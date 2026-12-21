"""Operações do futebol; cada gravação é confirmada em uma única transação."""
from contextvars import ContextVar
import math
import random
from datetime import datetime

from sqlalchemy import and_, case, delete, func, select
from sqlalchemy.orm import aliased

from sqlalchemy.exc import IntegrityError

from db import SessionLocal
from models import (GroupAccess, FootballGroup, MatchHistory, MatchPlayer, MatchTeam, PlayerMatchRating, Position,
                    Role, Team, TeamPlayer, User)


class NaoEncontrado(ValueError):
    pass


class Conflito(ValueError):
    pass


NAO_INFORMADO = object()
# Cada requisição ou sessão do menu mantém sua própria seleção.
grupo_ativo = ContextVar('grupo_ativo', default=1)


def listar_grupos(conta_id):
    with SessionLocal() as session:
        consulta = (select(FootballGroup, GroupAccess.permission).join(GroupAccess)
                    .where(GroupAccess.account_id == conta_id).order_by(FootballGroup.id))
        return [dict(id=g.id, nome=g.name, papel=papel) for g, papel in session.execute(consulta)]


def validar_grupo(ident):
    with SessionLocal() as session:
        exigir(session, FootballGroup, ident, 'Grupo')


def salvar_grupo(nome, conta_id, ident=None):
    nome = nome_valido(nome)
    with SessionLocal.begin() as session:
        grupo = FootballGroup() if ident is None else exigir(session, FootballGroup, ident, 'Grupo')
        grupo.name = nome
        session.add(grupo)
        try:
            session.flush()
        except IntegrityError as erro:
            raise Conflito('Já existe um grupo com esse nome.') from erro
        if ident is None:
            session.add(GroupAccess(group_id=grupo.id, account_id=conta_id, permission='administrador'))
        return dict(id=grupo.id, nome=grupo.name, papel='administrador')


def categoria_valida(categoria):
    if categoria not in ('mensalista', 'avulso'):
        raise ValueError('Selecione mensalista ou avulso.')
    return categoria


def vincular_atleta(ident, destino, rating_inicial, categoria='avulso'):
    nota_valida(rating_inicial)
    with SessionLocal.begin() as session:
        atleta = exigir(session, User, ident, 'Atleta')
        exigir(session, FootballGroup, destino, 'Grupo')
        perfil = User(group_id=destino, person_key=atleta.person_key,
                      membership_type=categoria_valida(categoria),
                      username=atleta.username, current_position_id=atleta.current_position_id,
                      rating=rating_inicial, initial_rating=rating_inicial)
        session.add(perfil)
        try:
            session.flush()
        except IntegrityError as erro:
            raise Conflito('O atleta já participa desse grupo.') from erro
        return dados_atleta(perfil)


def exigir(session, model, ident, descricao):
    if model in (User, Team, MatchHistory):
        registro = session.scalar(select(model).where(model.id == ident, model.group_id == grupo_ativo.get()))
    else:
        registro = session.get(model, ident)
    if registro is None:
        raise NaoEncontrado(f'{descricao} não encontrado: {ident}.')
    return registro


def nome_valido(nome):
    nome = nome.strip()
    if not nome or len(nome) > 100:
        raise ValueError('O nome deve ter entre 1 e 100 caracteres.')
    return nome


def nota_valida(nota):
    if not math.isfinite(nota) or not 0 <= nota <= 10:
        raise ValueError('A nota deve estar entre 0 e 10.')


def dados_atleta(atleta):
    return dict(id=atleta.id, nome=atleta.username, categoria=atleta.membership_type,
                posicao_id=atleta.current_position_id,
                posicao=atleta.current_position.position_title if atleta.current_position else 'Sem posição selecionada',
                anterior=atleta.last_position.position_title if atleta.last_position else 'Nenhuma',
                funcao_id=atleta.role_id,
                funcao=atleta.role.role_name if atleta.role else 'Sem função',
                nota=atleta.rating, nota_inicial=atleta.initial_rating,
                criado_em=atleta.created_at)


def cadastrar_atleta(nome, posicao_id, rating_inicial, categoria='avulso'):
    nome = nome_valido(nome.strip().upper())
    nota_valida(rating_inicial)
    posicao_id = 6 if posicao_id == 0 else posicao_id
    with SessionLocal.begin() as session:
        exigir(session, Position, posicao_id, 'Posição')
        atleta = User(group_id=grupo_ativo.get(), username=nome, membership_type=categoria_valida(categoria),
                      current_position_id=posicao_id,
                      initial_rating=rating_inicial, rating=rating_inicial)
        session.add(atleta)
        session.flush()
        resultado = dados_atleta(atleta)
    return resultado


def referencias(model):
    if model not in (Position, Role):
        raise ValueError('Tabela de referência inválida.')
    with SessionLocal() as session:
        coluna = model.position_title if model is Position else model.role_name
        return session.execute(select(model.id, coluna).order_by(model.id)).all()


def consultar_atleta(ident):
    with SessionLocal() as session:
        return dados_atleta(exigir(session, User, ident, 'Atleta'))


def editar_atleta(ident, nome=NAO_INFORMADO, posicao_id=NAO_INFORMADO, role_id=NAO_INFORMADO,
                  categoria=NAO_INFORMADO):
    with SessionLocal.begin() as session:
        atleta = exigir(session, User, ident, 'Atleta')
        if categoria is not NAO_INFORMADO:
            atleta.membership_type = categoria_valida(categoria)
        if nome is not NAO_INFORMADO:
            atleta.username = nome_valido(nome)
        if posicao_id is not NAO_INFORMADO:
            posicao_id = 6 if posicao_id == 0 else posicao_id
            exigir(session, Position, posicao_id, 'Posição')
            if atleta.current_position_id != posicao_id:
                atleta.last_position_id = atleta.current_position_id
                atleta.current_position_id = posicao_id
        if role_id is not NAO_INFORMADO:
            if role_id is not None:
                exigir(session, Role, role_id, 'Função')
            atleta.role_id = role_id
        session.flush()
        # Expira relacionamentos caso a edição tenha alterado suas chaves.
        session.expire(atleta, ['current_position', 'last_position', 'role'])
        resultado = dados_atleta(atleta)
    return resultado


def excluir_atleta(ident):
    with SessionLocal.begin() as session:
        atleta = exigir(session, User, ident, 'Atleta')
        vinculos = ((TeamPlayer, TeamPlayer.user_id),
                    (PlayerMatchRating, PlayerMatchRating.user_id))
        for model, coluna in vinculos:
            if session.scalar(select(model.id).where(coluna == ident).limit(1)) is not None:
                raise Conflito('Atleta vinculado a um time ou partida; exclusão bloqueada para preservar o histórico.')
        session.delete(atleta)


def detalhes_atletas():
    with SessionLocal() as session:
        atletas = session.scalars(select(User).where(User.group_id == grupo_ativo.get()).order_by(User.id)).all()
        return [dados_atleta(a) for a in atletas]


def rating_sorteio(atleta):
    nota = 5.0 if atleta.rating is None else float(atleta.rating)
    nota_valida(nota)
    return int(round(round(nota, 1) * 10))


def equilibrar_times(atletas):
    """Minimiza a diferença de somas em décimos, com tamanho e goleiros válidos."""
    atletas = list(atletas)
    random.shuffle(atletas)
    goleiros = [bool(a.current_position and
                     a.current_position.position_title.strip().casefold() == 'goleiro')
                for a in atletas]
    total_goleiros = sum(goleiros)
    if total_goleiros < 2:
        raise ValueError('Selecione pelo menos dois goleiros para criar os times.')
    notas = [rating_sorteio(a) for a in atletas]
    tamanho = len(atletas) // 2
    # Uma máscara de participantes por estado (quantidade, soma, goleiros).
    estados = {(0, 0, 0): 0}
    for indice, (nota, goleiro) in enumerate(zip(notas, goleiros)):
        novos = {}
        for (quantidade, soma, qtd_goleiros), mascara in estados.items():
            if quantidade >= tamanho or qtd_goleiros + goleiro >= total_goleiros:
                continue
            chave = (quantidade + 1, soma + nota, qtd_goleiros + goleiro)
            if chave not in estados and chave not in novos:
                novos[chave] = mascara | (1 << indice)
        estados.update(novos)
    total = sum(notas)
    melhores = []
    menor_diferenca = None
    for (quantidade, soma, qtd_goleiros), mascara in estados.items():
        if quantidade != tamanho or not 0 < qtd_goleiros < total_goleiros:
            continue
        diferenca = abs(total - 2 * soma)
        if menor_diferenca is None or diferenca < menor_diferenca:
            menor_diferenca = diferenca
            melhores = [mascara]
        elif diferenca == menor_diferenca:
            melhores.append(mascara)
    escolhidos = random.choice(melhores)
    grupos = [[], []]
    for indice, atleta in enumerate(atletas):
        grupos[0 if escolhidos & (1 << indice) else 1].append(atleta)
    random.shuffle(grupos)
    return grupos


ORDEM_POSICOES = ('goleiro', 'zagueiro', 'lateral', 'meio-campo', 'atacante', 'linha')


def ordem_posicao(membro):
    posicao = membro['posicao'].strip().casefold()
    indice = ORDEM_POSICOES.index(posicao) if posicao in ORDEM_POSICOES else len(ORDEM_POSICOES)
    return indice, membro['nome'].casefold(), membro['id']


def membros_com_posicao(atletas):
    membros = [dict(id=a.id, nome=a.username, posicao_id=a.current_position_id,
                    rating=round(a.rating, 1) if a.rating is not None else None,
                    posicao=a.current_position.position_title if a.current_position else 'Sem posição selecionada')
               for a in atletas]
    return sorted(membros, key=ordem_posicao)


def previa_sorteio(ids, nomes):
    """Calcula uma prévia sem inserir times ou integrantes."""
    if len(ids) != len(set(ids)):
        raise ValueError('Não repita IDs de atletas.')
    if len(nomes) != 2:
        raise ValueError('Informe os nomes dos dois times.')
    nomes = [nome_valido(n) for n in nomes]
    with SessionLocal() as session:
        atletas = [exigir(session, User, ident, 'Atleta') for ident in ids]
        grupos = equilibrar_times(atletas)
        times = []
        for nome, grupo in zip(nomes, grupos):
            total = sum(rating_sorteio(a) for a in grupo) / 10
            times.append(dict(nome=nome,
                              atletas=membros_com_posicao(grupo),
                              rating_total=total, rating_medio=round(total / len(grupo), 1),
                              sem_rating=[a.username for a in grupo if a.rating is None]))
        return dict(times=times, diferenca=round(abs(times[0]['rating_total'] - times[1]['rating_total']), 1))


def confirmar_times(times):
    """Valida e salva a composição confirmada, sem executar outro sorteio."""
    if len(times) != 2:
        raise ValueError('Confirme exatamente dois times.')
    nomes = [nome_valido(t['nome']) for t in times]
    ids = [ident for t in times for ident in t['atleta_ids']]
    if not ids or len(ids) != len(set(ids)):
        raise ValueError('Cada atleta deve aparecer uma única vez nos times.')
    if any(not t['atleta_ids'] for t in times) or abs(len(times[0]['atleta_ids']) - len(times[1]['atleta_ids'])) > 1:
        raise ValueError('Os times devem ter participantes e diferença máxima de um atleta.')
    with SessionLocal.begin() as session:
        grupos = [[exigir(session, User, ident, 'Atleta') for ident in t['atleta_ids']] for t in times]
        for grupo in grupos:
            if not any(a.current_position and a.current_position.position_title.strip().casefold() == 'goleiro' for a in grupo):
                raise ValueError('Cada time precisa ter pelo menos um goleiro.')
        resultado = []
        for nome, grupo in zip(nomes, grupos):
            time = Team(group_id=grupo_ativo.get(), team_name=nome)
            session.add(time)
            session.flush()
            session.add_all([TeamPlayer(team_id=time.id, user_id=a.id) for a in grupo])
            resultado.append(dict(id=time.id, nome=nome,
                                  atletas=membros_com_posicao(grupo)))
        return resultado


def sortear_times(ids, nomes):
    if len(ids) != len(set(ids)):
        raise ValueError('Não repita IDs de atletas.')
    if len(nomes) != 2:
        raise ValueError('Informe os nomes dos dois times.')
    nomes = [nome_valido(n) for n in nomes]
    with SessionLocal.begin() as session:
        atletas = [exigir(session, User, ident, 'Atleta') for ident in ids]
        grupos = equilibrar_times(atletas)
        resultado = []
        for nome, grupo in zip(nomes, grupos):
            time = Team(group_id=grupo_ativo.get(), team_name=nome)
            session.add(time)
            session.flush()
            session.add_all([TeamPlayer(team_id=time.id, user_id=a.id) for a in grupo])
            resumo = dict(total=sum(rating_sorteio(a) for a in grupo) / 10,
                          quantidade=len(grupo),
                          ids=[a.id for a in grupo],
                          sem_rating=[a.username for a in grupo if a.rating is None])
            resultado.append((time.id, nome, [a.username for a in grupo], resumo))
        return resultado


def consultar_times(partida_id=None, time_id=None):
    with SessionLocal() as session:
        consulta = select(Team).where(Team.group_id == grupo_ativo.get()).order_by(Team.id)
        if time_id is not None:
            exigir(session, Team, time_id, 'Time')
            consulta = consulta.where(Team.id == time_id)
        if partida_id is not None:
            exigir(session, MatchHistory, partida_id, 'Partida')
            consulta = (consulta.join(MatchTeam, MatchTeam.team_id == Team.id)
                        .where(MatchTeam.match_id == partida_id).distinct())
        times = session.scalars(consulta).all()
        resultado = []
        for time in times:
            vinculo = MatchPlayer if partida_id is not None else TeamPlayer
            jogadores = (select(User).join(vinculo, vinculo.user_id == User.id)
                         .where(vinculo.team_id == time.id, User.group_id == time.group_id))
            if partida_id is not None:
                jogadores = jogadores.where(MatchPlayer.match_id == partida_id)
            atletas = membros_com_posicao(session.scalars(jogadores))
            membros = [(a['id'], a['nome']) for a in atletas]
            resultado.append(dict(id=time.id, nome=time.team_name, membros=membros, atletas=atletas))
        return resultado


def validar_participantes(session, times, placar, participantes, sem_autor):
    elencos = {time: set(session.scalars(
        select(TeamPlayer.user_id).join(User, User.id == TeamPlayer.user_id)
        .where(TeamPlayer.team_id == time, User.group_id == grupo_ativo.get())))
        for time in times}
    if participantes is None:
        participantes = [dict(time_id=time, atleta_id=atleta)
                         for time in times for atleta in elencos[time]]
        sem_autor = placar
    vistos = set()
    por_time = {time: [] for time in times}
    for p in participantes:
        time, atleta = p['time_id'], p['atleta_id']
        if time not in elencos or atleta not in elencos[time]:
            raise ValueError('Participante fora do elenco do time informado.')
        if atleta in vistos:
            raise ValueError('Um atleta só pode jogar uma vez por partida.')
        vistos.add(atleta)
        por_time[time].append(p)
        if p.get('nota') is not None:
            nota_valida(p['nota'])
        if any(type(n) is not int or n < 0 for n in (p.get('gols', 0), p.get('assistencias', 0))):
            raise ValueError('Gols e assistências devem ser inteiros não negativos.')
    for time, gols, extras in zip(times, placar, sem_autor):
        elenco = por_time[time]
        if not elenco:
            raise ValueError('Selecione ao menos um participante de cada time.')
        if extras < 0 or sum(p.get('gols', 0) for p in elenco) + extras != gols:
            raise ValueError('O total de gols individuais e sem autor deve corresponder ao placar.')
        if sum(p.get('assistencias', 0) for p in elenco) > gols:
            raise ValueError('As assistências não podem superar os gols do time.')
        if any(p.get('assistencias', 0) + p.get('gols', 0) > gols for p in elenco):
            raise ValueError('O atleta não pode dar assistência para um gol próprio.')
    return participantes


def salvar_participantes(session, partida, participantes):
    # Ausência de "nota" preserva a avaliação. Um valor nulo a remove.
    anteriores = session.scalars(select(PlayerMatchRating).where(
        PlayerMatchRating.match_id == partida.id)).all()
    manter = {p['atleta_id'] for p in participantes if 'nota' not in p}
    recalcular = set()
    for avaliacao in anteriores:
        if avaliacao.user_id not in manter:
            recalcular.add(avaliacao.user_id)
            session.delete(avaliacao)
    session.execute(delete(MatchPlayer).where(MatchPlayer.match_id == partida.id))
    for p in participantes:
        session.add(MatchPlayer(match_id=partida.id, user_id=p['atleta_id'], team_id=p['time_id'],
                                goals=p.get('gols', 0), assists=p.get('assistencias', 0)))
        if p.get('nota') is not None:
            session.add(PlayerMatchRating(match_id=partida.id, user_id=p['atleta_id'], rating=p['nota']))
            recalcular.add(p['atleta_id'])
    session.flush()
    for ident in sorted(recalcular):
        recalcular_rating(session, exigir(session, User, ident, 'Atleta'))


def registrar_partida(time1, time2, gols1, gols2, data, *, participantes=None,
                       sem_autor=(0, 0), partida_id=None, vale_pontos=True):
    if time1 == time2:
        raise ValueError('Selecione dois times diferentes.')
    if any(type(g) is not int or g < 0 for g in (gols1, gols2)):
        raise ValueError('Os gols devem ser números inteiros não negativos.')
    if not isinstance(data, datetime):
        raise ValueError('Data da partida inválida.')
    with SessionLocal.begin() as session:
        if partida_id is not None:
            partida = exigir(session, MatchHistory, partida_id, 'Partida')
            if participantes is None:
                raise ValueError('Informe os participantes ao corrigir o resultado.')
        for ident in (time1, time2):
            exigir(session, Team, ident, 'Time')
        participantes = validar_participantes(session, (time1, time2), (gols1, gols2),
                                              participantes, sem_autor)
        if partida_id is None:
            partida = MatchHistory(group_id=grupo_ativo.get(), counts_for_standings=int(vale_pontos))
            session.add(partida)
        else:
            session.execute(delete(MatchTeam).where(MatchTeam.match_id == partida.id))
        partida.match_date = data
        session.flush()
        session.add_all([MatchTeam(match_id=partida.id, team_id=ident, goals=gols)
                         for ident, gols in ((time1, gols1), (time2, gols2))])
        salvar_participantes(session, partida, participantes)
        return partida.id


def avaliar_atleta(partida_id, atleta_id, nota):
    nota_valida(nota)
    with SessionLocal.begin() as session:
        exigir(session, MatchHistory, partida_id, 'Partida')
        atleta = exigir(session, User, atleta_id, 'Atleta')
        participante = session.scalar(select(MatchPlayer.id).where(
            MatchPlayer.match_id == partida_id, MatchPlayer.user_id == atleta_id))
        if participante is None:
            raise ValueError('O atleta não participou dessa partida.')
        notas = session.scalars(select(PlayerMatchRating).where(
            PlayerMatchRating.match_id == partida_id, PlayerMatchRating.user_id == atleta_id)
            .order_by(PlayerMatchRating.id)).all()
        if notas:
            notas[0].rating = nota
            # Normaliza eventuais duplicatas preexistentes para uma nota por partida.
            for duplicada in notas[1:]:
                session.delete(duplicada)
        else:
            session.add(PlayerMatchRating(match_id=partida_id, user_id=atleta_id, rating=nota))
        session.flush()
        recalcular_rating(session, atleta)
        session.flush()
        resultado = dados_atleta(atleta)
    return resultado


def recalcular_rating(session, atleta):
    medias = (select(func.avg(PlayerMatchRating.rating).label('nota'))
              .join(MatchHistory, MatchHistory.id == PlayerMatchRating.match_id)
              .where(PlayerMatchRating.user_id == atleta.id, MatchHistory.group_id == atleta.group_id)
              .group_by(PlayerMatchRating.match_id).subquery())
    soma, quantidade = session.execute(select(
        func.coalesce(func.sum(medias.c.nota), 0), func.count(medias.c.nota))).one()
    soma = float(soma)
    if atleta.initial_rating is not None:
        soma += float(atleta.initial_rating)
        quantidade += 1
    atleta.rating = soma / quantidade if quantidade else None


def excluir_time(ident):
    with SessionLocal.begin() as session:
        time = exigir(session, Team, ident, 'Time')
        if session.scalar(select(MatchTeam.id).where(MatchTeam.team_id == ident).limit(1)) is not None:
            raise Conflito('Time vinculado a uma partida. Exclua a partida antes de excluir o time.')
        session.execute(delete(TeamPlayer).where(TeamPlayer.team_id == ident))
        session.delete(time)


def excluir_partida(ident):
    with SessionLocal.begin() as session:
        partida = exigir(session, MatchHistory, ident, 'Partida')
        atletas = session.scalars(select(User).where(User.group_id == partida.group_id, User.id.in_(
            select(PlayerMatchRating.user_id).where(PlayerMatchRating.match_id == ident)))).all()
        session.execute(delete(PlayerMatchRating).where(PlayerMatchRating.match_id == ident))
        session.execute(delete(MatchPlayer).where(MatchPlayer.match_id == ident))
        session.execute(delete(MatchTeam).where(MatchTeam.match_id == ident))
        session.delete(partida)
        session.flush()
        for atleta in atletas:
            recalcular_rating(session, atleta)


def consultar_partidas(partida_id=None):
    with SessionLocal() as session:
        resultado = []
        consulta = select(MatchHistory).where(MatchHistory.group_id == grupo_ativo.get()).order_by(MatchHistory.id)
        if partida_id is not None:
            exigir(session, MatchHistory, partida_id, 'Partida')
            consulta = consulta.where(MatchHistory.id == partida_id)
        for partida in session.scalars(consulta):
            placar = session.execute(select(Team.id, Team.team_name, MatchTeam.goals)
                      .join(MatchTeam, MatchTeam.team_id == Team.id)
                      .where(MatchTeam.match_id == partida.id, Team.group_id == partida.group_id).order_by(MatchTeam.id)).all()
            notas = session.execute(select(User.id, User.username, PlayerMatchRating.rating)
                     .join(PlayerMatchRating, PlayerMatchRating.user_id == User.id)
                     .where(PlayerMatchRating.match_id == partida.id, User.group_id == partida.group_id)
                     .order_by(PlayerMatchRating.id)).all()
            jogadores = session.scalars(select(MatchPlayer)
                        .where(MatchPlayer.match_id == partida.id).order_by(MatchPlayer.id))
            resultado.append(dict(id=partida.id, data=partida.match_date,
                             participantes=[dict(atleta_id=p.user_id, time_id=p.team_id,
                                                  gols=p.goals, assistencias=p.assists) for p in jogadores],
                             vale_pontos=bool(partida.counts_for_standings),
                             placar=[(nome, gols) for _, nome, gols in placar],
                             notas=[(nome, nota) for _, nome, nota in notas],
                             times=[dict(id=ident, nome=nome, gols=gols) for ident, nome, gols in placar],
                             avaliacoes=[dict(atleta_id=ident, nome=nome, nota=nota)
                                         for ident, nome, nota in notas]))
        return resultado


def artilharia():
    """Agrega apenas participações válidas, usando o placar final para contar vitórias."""
    grupo = grupo_ativo.get()
    adversario = aliased(MatchTeam)
    totais = (
        select(MatchPlayer.user_id,
               func.sum(MatchPlayer.goals).label('gols'),
               func.count(MatchPlayer.id).label('jogos'),
               func.sum(case((MatchTeam.goals > adversario.goals, 1), else_=0)).label('vitorias'))
        .select_from(MatchPlayer)
        .join(MatchHistory, MatchHistory.id == MatchPlayer.match_id)
        .join(MatchTeam, and_(MatchTeam.match_id == MatchPlayer.match_id,
                              MatchTeam.team_id == MatchPlayer.team_id))
        .join(adversario, and_(adversario.match_id == MatchPlayer.match_id,
                               adversario.team_id != MatchPlayer.team_id))
        .where(MatchHistory.group_id == grupo, MatchHistory.counts_for_standings == 1)
        .group_by(MatchPlayer.user_id).subquery()
    )
    consulta = (
        select(User.id, User.username, totais.c.gols, totais.c.jogos, totais.c.vitorias)
        .outerjoin(totais, totais.c.user_id == User.id)
        .where(User.group_id == grupo)
        .order_by(totais.c.jogos.is_(None), totais.c.gols.desc(), totais.c.vitorias.desc(),
                  User.username, User.id)
    )
    resultado = []
    anterior = colocacao = None
    with SessionLocal() as session:
        for indice, (ident, nome, gols, jogos, vitorias) in enumerate(session.execute(consulta), 1):
            # O nome estabiliza a exibição de empatados sem alterar a colocação.
            if (gols, vitorias) != anterior:
                colocacao = indice if jogos else None
                anterior = (gols, vitorias)
            resultado.append(dict(atleta_id=ident, nome=nome, colocacao=colocacao,
                                  gols=int(gols or 0), jogos=jogos or 0, vitorias=int(vitorias or 0)))
    return resultado
