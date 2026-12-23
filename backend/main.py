from datetime import datetime, time
import os
from typing import Annotated

from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi import Request, APIRouter, Depends, Query, FastAPI, HTTPException, Path, Response
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

import contas
import email_contas
import futebol
from models import Position, Role
from schemas import (ArtilhariaResposta, GrupoEntrada, VinculoEntrada, AtletaCadastro, AtletaResposta, AtletaEdicao, ExclusaoMultipla,
                     ResultadoExclusao, ReferenciaResposta, TimeResposta,
                     SorteioEntrada, PartidaCadastro, PartidaEdicao,
                     PartidaResposta, AvaliacaoEntrada, PreviaResposta, ConfirmacaoEntrada)

IdRota = Annotated[int, Path(gt=0)]

email_contas.validar_configuracao()
app = FastAPI(title="Fut Manager API",
              openapi_url=None if os.getenv("APP_ENV") == "production" else "/openapi.json")
app.include_router(contas.router)
Conta = Annotated[contas.Account, Depends(contas.exigir_conta)]


@app.middleware("http")
async def proteger_requisicao(request: Request, call_next):
    if request.method not in ('GET', 'HEAD', 'OPTIONS'):
        origem = request.headers.get('origin')
        if (origem and origem != f'{request.url.scheme}://{request.url.netloc}') or (
                request.headers.get('sec-fetch-site') in ('cross-site', 'same-site')):
            return JSONResponse(status_code=403, content={'detail': 'Origem não autorizada.'})
    resposta = await call_next(request)
    resposta.headers['Cache-Control'] = 'no-store'
    return resposta


@app.exception_handler(RequestValidationError)
async def erro_validacao(request, erro):
    # Evita devolver a senha ou o código no campo input.
    problemas = [dict(loc=e['loc'], msg=e['msg'], type=e['type']) for e in erro.errors()]
    return JSONResponse(status_code=422, content={'detail': problemas})


class GrupoResposta(ReferenciaResposta):
    papel: contas.Papel


@app.get("/")
def inicio():
    return {"mensagem": "Fut Manager API funcionando"}


@app.exception_handler(SQLAlchemyError)
async def erro_banco(request, error):
    return JSONResponse(status_code=503, content={
        'detail': 'Não foi possível concluir a operação no banco. Tente novamente.'})


@app.exception_handler(futebol.NaoEncontrado)
async def erro_nao_encontrado(request, error):
    return JSONResponse(status_code=404, content={'detail': str(error)})


@app.exception_handler(futebol.Conflito)
async def erro_conflito(request, error):
    return JSONResponse(status_code=409, content={'detail': str(error)})


@app.exception_handler(ValueError)
async def erro_regra(request, error):
    return JSONResponse(status_code=422, content={'detail': str(error)})


@app.get('/grupos', response_model=list[GrupoResposta], tags=['Grupos'])
def listar_grupos(conta: Conta):
    return futebol.listar_grupos(conta.id)


@app.post('/grupos', response_model=GrupoResposta, status_code=201, tags=['Grupos'])
def criar_grupo(dados: GrupoEntrada, conta: Conta):
    return futebol.salvar_grupo(dados.nome, conta.id)


@app.patch('/grupos/{ident}', response_model=GrupoResposta, tags=['Grupos'])
def renomear_grupo(ident: IdRota, dados: GrupoEntrada, conta: Conta):
    contas.autorizar(conta.id, ident, 'administrador')
    return futebol.salvar_grupo(dados.nome, conta.id, ident)


def exigir_grupo(minimo):
    async def selecionar_grupo(conta: Conta, grupo_id: Annotated[int, Query(gt=0)] = 1):
        await run_in_threadpool(contas.autorizar, conta.id, grupo_id, minimo)
        token = futebol.grupo_ativo.set(grupo_id)
        try:
            yield
        finally:
            futebol.grupo_ativo.reset(token)
    return Depends(selecionar_grupo)


leitura = APIRouter(dependencies=[exigir_grupo('consulta')])
escrita = APIRouter(dependencies=[exigir_grupo('organizador')])
administracao = APIRouter(dependencies=[exigir_grupo('administrador')])


@escrita.post('/atletas/{ident}/vinculos', response_model=AtletaResposta, status_code=201, tags=['Grupos'])
def vincular_atleta(ident: IdRota, dados: VinculoEntrada, conta: Conta):
    contas.autorizar(conta.id, dados.grupo_destino_id, "organizador")
    return futebol.vincular_atleta(ident, dados.grupo_destino_id, dados.rating_inicial, dados.categoria)


@leitura.get('/atletas', response_model=list[AtletaResposta], tags=['Atletas'])
def listar_atletas():
    return futebol.detalhes_atletas()


@escrita.post('/atletas', response_model=AtletaResposta, status_code=201, tags=['Atletas'])
def cadastrar_atleta(dados: AtletaCadastro):
    try:
        return futebol.cadastrar_atleta(dados.nome, dados.posicao_id, dados.rating_inicial, dados.categoria)
    except ValueError as erro:
        raise HTTPException(status_code=422, detail=str(erro)) from None


@leitura.get('/atletas/{ident}', response_model=AtletaResposta, tags=['Atletas'],
         summary='Pesquisar atleta por ID',
         description='Retorna nome, posição, função, posição anterior, ratings e data de cadastro. ID inexistente retorna 404.')
def consultar_atleta(ident: IdRota):
    return futebol.consultar_atleta(ident)


@escrita.patch('/atletas/{ident}', response_model=AtletaResposta, tags=['Atletas'])
def editar_atleta(ident: IdRota, dados: AtletaEdicao):
    campos = dados.model_dump(exclude_unset=True)
    if 'funcao_id' in campos:
        campos['role_id'] = campos.pop('funcao_id')
    return futebol.editar_atleta(ident, **campos)


@administracao.delete('/atletas/{ident}', status_code=204, tags=['Atletas'])
def excluir_atleta(ident: IdRota):
    futebol.excluir_atleta(ident)
    return Response(status_code=204)


@administracao.post('/atletas/exclusao', response_model=list[ResultadoExclusao], tags=['Atletas'],
          description='Exclui individualmente os IDs livres; preserva vinculados. Pode haver sucesso parcial.')
def excluir_atletas(dados: ExclusaoMultipla):
    resultados = []
    for ident in dict.fromkeys(dados.ids):
        try:
            futebol.excluir_atleta(ident)
        except ValueError as erro:
            resultados.append(dict(id=ident, excluido=False, motivo=str(erro)))
        except SQLAlchemyError:
            resultados.append(dict(id=ident, excluido=False, motivo='Falha no banco; exclusão não confirmada.'))
        else:
            resultados.append(dict(id=ident, excluido=True))
    return resultados


@app.get('/posicoes', response_model=list[ReferenciaResposta], tags=['Referências'])
def listar_posicoes(conta: Conta):
    return [dict(id=ident, nome=nome) for ident, nome in futebol.referencias(Position)]


@app.get('/funcoes', response_model=list[ReferenciaResposta], tags=['Referências'])
def listar_funcoes(conta: Conta):
    return [dict(id=ident, nome=nome) for ident, nome in futebol.referencias(Role)]


def resposta_time(time):
    return dict(id=time['id'], nome=time['nome'],
                atletas=time['atletas'])


@leitura.get('/times', response_model=list[TimeResposta], tags=['Times'])
def listar_times():
    return [resposta_time(t) for t in futebol.consultar_times()]


@leitura.get('/times/{ident}', response_model=TimeResposta, tags=['Times'])
def consultar_time(ident: IdRota):
    return resposta_time(futebol.consultar_times(time_id=ident)[0])


@administracao.delete('/times/{ident}', status_code=204, tags=['Times'],
            description='Exclui o time e seus vínculos com atletas. Times ligados a partidas retornam 409. Os atletas são preservados.')
def excluir_time(ident: IdRota):
    futebol.excluir_time(ident)
    return Response(status_code=204)


@escrita.post('/times/sorteio', response_model=PreviaResposta, tags=['Times'],
          description='Gera uma prévia sem salvar. Confirme a composição em POST /times/confirmacao.')
def sortear_times(dados: SorteioEntrada):
    return futebol.previa_sorteio(dados.atleta_ids, dados.nomes)


@escrita.post('/times/confirmacao', response_model=list[TimeResposta], status_code=201, tags=['Times'],
          description='Salva os dois times apresentados após confirmação explícita. Não sorteia novamente.')
def confirmar_times(dados: ConfirmacaoEntrada):
    return futebol.confirmar_times([t.model_dump() for t in dados.times])


def resposta_partida(partida):
    return dict(id=partida['id'], data=partida['data'].date() if partida['data'] else None,
                vale_pontos=partida['vale_pontos'], participantes=partida['participantes'],
                times=partida['times'], avaliacoes=partida['avaliacoes'])


@leitura.get('/partidas', response_model=list[PartidaResposta], tags=['Partidas'])
def listar_partidas():
    return [resposta_partida(p) for p in futebol.consultar_partidas()]


@leitura.get('/partidas/{ident}', response_model=PartidaResposta, tags=['Partidas'])
def consultar_partida(ident: IdRota):
    return resposta_partida(futebol.consultar_partidas(ident)[0])


@administracao.delete('/partidas/{ident}', status_code=204, tags=['Partidas'],
            description='Exclui a partida, seus placares e avaliações. Recalcula os ratings dos avaliados. Preserva times e atletas.')
def excluir_partida(ident: IdRota):
    futebol.excluir_partida(ident)
    return Response(status_code=204)


@leitura.get('/partidas/{ident}/times', response_model=list[TimeResposta], tags=['Partidas'])
def times_da_partida(ident: IdRota):
    return [resposta_time(t) for t in futebol.consultar_times(partida_id=ident)]


@escrita.post('/partidas', response_model=PartidaResposta, status_code=201, tags=['Partidas'])
def registrar_partida(dados: PartidaCadastro):
    return salvar_resultado(dados)


@escrita.put('/partidas/{ident}', response_model=PartidaResposta, tags=['Partidas'])
def corrigir_partida(ident: IdRota, dados: PartidaEdicao):
    return salvar_resultado(dados, ident)


def salvar_resultado(dados, ident=None):
    participantes = None if dados.participantes is None else [
        p.model_dump(exclude_unset=True) for p in dados.participantes]
    ident = futebol.registrar_partida(
        dados.time1_id, dados.time2_id, dados.gols1, dados.gols2,
        datetime.combine(dados.data, time.min), participantes=participantes,
        sem_autor=(dados.sem_autor1, dados.sem_autor2), partida_id=ident,
        vale_pontos=dados.vale_pontos if ident is None else None)
    return resposta_partida(futebol.consultar_partidas(ident)[0])


@escrita.put('/partidas/{partida_id}/avaliacoes/{atleta_id}', response_model=AtletaResposta, tags=['Avaliações'])
def avaliar_atleta(partida_id: IdRota, atleta_id: IdRota, dados: AvaliacaoEntrada):
    return futebol.avaliar_atleta(partida_id, atleta_id, dados.nota)


@leitura.get('/artilharia', response_model=list[ArtilhariaResposta], tags=['Artilharia'],
             summary='Listar atletas do grupo por gols e depois por vitórias')
def listar_artilharia():
    return futebol.artilharia()


app.include_router(leitura)
app.include_router(escrita)
app.include_router(administracao)
