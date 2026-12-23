"""Contas de acesso, sessões revogáveis e permissões por grupo."""
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import os
import secrets
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

import futebol
import email_contas
from db import engine
from migrate_accounts import CODE_FILE
from models import Account, FirstAccess, FootballGroup, GroupAccess, GroupInvite, LoginSession

router = APIRouter(tags=['Contas'])
Papel = Literal['administrador', 'organizador', 'consulta']
NIVEIS = {'consulta': 1, 'organizador': 2, 'administrador': 3}
COOKIE = 'fut_sessao'
DURACAO = 12 * 60 * 60
ITERACOES = 600_000


class Credenciais(BaseModel):
    model_config = ConfigDict(extra='forbid')
    email: EmailStr = Field(max_length=254)
    senha: SecretStr = Field(max_length=128)


class SenhaNova(Credenciais):
    codigo_email: SecretStr | None = Field(default=None, max_length=8)

    @field_validator('senha')
    @classmethod
    def validar_senha(cls, value):
        if len(value.get_secret_value().strip()) < 7:
            raise ValueError('Use pelo menos 7 caracteres na senha.')
        return value


class Cadastro(SenhaNova):
    nome: str = Field(min_length=1, max_length=100)
    codigo: SecretStr | None = None


class PedidoCodigo(BaseModel):
    model_config = ConfigDict(extra='forbid')
    email: EmailStr = Field(max_length=254)
    finalidade: Literal['cadastro', 'recuperacao']


class Permissao(BaseModel):
    model_config = ConfigDict(extra='forbid')
    papel: Papel


class NovoAcesso(Permissao):
    email: EmailStr = Field(max_length=254)


class Convite(BaseModel):
    model_config = ConfigDict(extra='forbid')
    token: SecretStr = Field(min_length=43, max_length=43)


def agora():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def resumo(valor):
    return hashlib.sha256(valor.encode()).hexdigest()


def proteger(senha, salt=None, rodadas=ITERACOES):
    salt = salt or secrets.token_hex(16)
    chave = hashlib.pbkdf2_hmac('sha256', senha.encode(), bytes.fromhex(salt), rodadas)
    return f'pbkdf2_sha256${rodadas}${salt}${chave.hex()}'


def autenticar(email, senha):
    with futebol.SessionLocal() as session:
        conta = session.scalar(select(Account).where(Account.email == email.strip().lower()))
        if conta:
            _, rodadas, salt, _ = conta.password_hash.split('$')
            teste = proteger(senha, salt, int(rodadas))
            if hmac.compare_digest(teste, conta.password_hash):
                return conta
        else:
            proteger(senha)
    raise HTTPException(401, 'E-mail ou senha incorretos.')


def dados(conta):
    return dict(id=conta.id, nome=conta.name, email=conta.email)


def obter_conta(request: Request):
    token = request.cookies.get(COOKIE)
    if token:
        with futebol.SessionLocal() as session:
            return session.scalar(select(Account).join(LoginSession).where(
                LoginSession.token_hash == resumo(token), LoginSession.expires_at > agora()))
    return None


def exigir_conta(conta=Depends(obter_conta)):
    if not conta:
        raise HTTPException(401, 'Entre na sua conta para continuar.')
    return conta


def conferir_acesso(session, conta_id, grupo_id, minimo='consulta'):
    acesso = session.scalar(select(GroupAccess).where(
        GroupAccess.account_id == conta_id, GroupAccess.group_id == grupo_id))
    if not acesso:
        raise futebol.NaoEncontrado('Grupo não encontrado.')
    if NIVEIS.get(acesso.permission, 0) < NIVEIS[minimo]:
        raise HTTPException(403, 'Seu perfil não permite esta operação neste grupo.')
    return acesso.permission


def autorizar(conta_id, grupo_id, minimo='consulta'):
    with futebol.SessionLocal() as session:
        return conferir_acesso(session, conta_id, grupo_id, minimo)


def iniciar_sessao(session, conta, request, response):
    token = secrets.token_urlsafe(32)
    anterior = request.cookies.get(COOKIE, '')
    session.execute(delete(LoginSession).where(
        (LoginSession.expires_at <= agora()) | (LoginSession.token_hash == resumo(anterior))))
    session.add(LoginSession(account_id=conta.id, token_hash=resumo(token),
                             expires_at=agora() + timedelta(seconds=DURACAO)))
    response.set_cookie(COOKIE, token, httponly=True, samesite='strict', max_age=DURACAO,
                        secure=request.url.scheme == 'https' or os.getenv('COOKIE_SECURE') == '1')
    return dados(conta)


@router.get('/auth/sessao')
def estado(conta=Depends(obter_conta)):
    with futebol.SessionLocal() as session:
        estado = session.get(FirstAccess, 1)
        return dict(conta=dados(conta) if conta else None, email_ativo=email_contas.habilitado(),
                    primeiro_acesso=bool(estado and estado.code_hash))


@router.post('/auth/codigo', status_code=202)
def solicitar_codigo(entrada: PedidoCodigo, request: Request, tarefas: BackgroundTasks):
    if not email_contas.habilitado():
        raise HTTPException(503, 'Envio de e-mail indisponível neste ambiente.')
    email = entrada.email.lower()
    email_contas.limitar(request, 'codigo', email, 4)
    tarefas.add_task(email_contas.emitir, email, entrada.finalidade)
    return {'mensagem': 'Se o endereço puder ser usado, você receberá um código válido por 15 minutos.'}


def conferir_codigo(session, entrada, finalidade):
    codigo = entrada.codigo_email.get_secret_value() if entrada.codigo_email else ''
    return email_contas.consumir(session, entrada.email.lower(), finalidade, codigo)


def codigo_invalido():
    # Retornar a resposta permite confirmar a contagem de erros na transação.
    return JSONResponse(status_code=422, content={'detail': 'Código inválido ou expirado. Solicite outro código.'})


@router.post('/auth/redefinir', status_code=204)
def redefinir(entrada: SenhaNova, request: Request):
    if not email_contas.habilitado():
        raise HTTPException(503, 'Recuperação indisponível neste ambiente.')
    email_contas.limitar(request, 'recuperacao', entrada.email, 10)
    with futebol.SessionLocal.begin() as session:
        if not conferir_codigo(session, entrada, 'recuperacao'):
            return codigo_invalido()
        conta = session.scalar(select(Account).where(Account.email == entrada.email.lower()).with_for_update())
        if not conta:
            return codigo_invalido()
        conta.password_hash = proteger(entrada.senha.get_secret_value())
        session.execute(delete(LoginSession).where(LoginSession.account_id == conta.id))
    return Response(status_code=204)


@router.post('/auth/cadastro', status_code=201)
def cadastrar(entrada: Cadastro, request: Request, response: Response):
    email_contas.limitar(request, 'cadastro', entrada.email, 12)
    nome = futebol.nome_valido(entrada.nome)
    with futebol.SessionLocal.begin() as session:
        estado = session.get(FirstAccess, 1, with_for_update=True)
        if not estado:
            raise HTTPException(503, 'Execute a migração de contas.')
        primeiro = bool(estado.code_hash)
        if primeiro:
            codigo = entrada.codigo.get_secret_value().strip() if entrada.codigo else ''
            if not codigo or not hmac.compare_digest(estado.code_hash, resumo(codigo)):
                raise HTTPException(403, 'Confira o código de primeiro acesso no computador do servidor.')
        elif entrada.codigo:
            raise futebol.Conflito('O primeiro acesso já foi concluído. Entre na sua conta.')
        if email_contas.habilitado() and not conferir_codigo(session, entrada, 'cadastro'):
            return codigo_invalido()
        conta = Account(name=nome, email=entrada.email.lower(),
                        password_hash=proteger(entrada.senha.get_secret_value()))
        session.add(conta)
        try:
            session.flush()
        except IntegrityError as erro:
            raise futebol.Conflito('Já existe uma conta com este e-mail.') from erro
        if primeiro:
            for grupo in session.scalars(select(FootballGroup)):
                session.add(GroupAccess(group_id=grupo.id, account_id=conta.id, permission='administrador'))
            estado.code_hash = None
        local = session.get_bind() is engine
        resultado = iniciar_sessao(session, conta, request, response)
    if primeiro and local:
        try:
            CODE_FILE.unlink(missing_ok=True)
        except OSError:
            pass  # O código já foi invalidado na transação.
    return resultado


@router.post('/auth/login')
def entrar(entrada: Credenciais, request: Request, response: Response):
    email_contas.limitar(request, 'login', entrada.email, 10)
    conta = autenticar(entrada.email, entrada.senha.get_secret_value())
    with futebol.SessionLocal.begin() as session:
        atual = session.get(Account, conta.id, with_for_update=True)
        if not atual or atual.password_hash != conta.password_hash:
            raise HTTPException(401, 'Entre novamente com sua senha atual.')
        return iniciar_sessao(session, conta, request, response)


@router.post('/auth/logout', status_code=204)
def sair(request: Request, response: Response):
    with futebol.SessionLocal.begin() as session:
        session.execute(delete(LoginSession).where(
            LoginSession.token_hash == resumo(request.cookies.get(COOKIE, ''))))
    response.delete_cookie(COOKIE, httponly=True, samesite='strict')


def administrar(session, conta, grupo_id):
    # Serializa alterações de administradores para preservar o controle do grupo.
    session.scalar(select(FootballGroup).where(FootballGroup.id == grupo_id).with_for_update())
    conferir_acesso(session, conta.id, grupo_id, 'administrador')


@router.get('/grupos/{grupo_id}/acessos')
def membros(grupo_id: int, conta=Depends(exigir_conta)):
    with futebol.SessionLocal() as session:
        conferir_acesso(session, conta.id, grupo_id, 'administrador')
        registros = session.execute(select(Account, GroupAccess.permission).join(GroupAccess)
                                    .where(GroupAccess.group_id == grupo_id).order_by(Account.name))
        return [dict(**dados(usuario), papel=papel) for usuario, papel in registros]


@router.post('/grupos/{grupo_id}/acessos', status_code=201)
def adicionar(grupo_id: int, entrada: NovoAcesso, conta=Depends(exigir_conta)):
    with futebol.SessionLocal.begin() as session:
        administrar(session, conta, grupo_id)
        usuario = session.scalar(select(Account).where(Account.email == entrada.email.lower()))
        if not usuario:
            raise futebol.NaoEncontrado('Peça à pessoa que crie uma conta com esse e-mail primeiro.')
        session.add(GroupAccess(group_id=grupo_id, account_id=usuario.id, permission=entrada.papel))
        try:
            session.flush()
        except IntegrityError as erro:
            raise futebol.Conflito('A conta já tem acesso ao grupo.') from erro
        return dict(**dados(usuario), papel=entrada.papel)


def alterar_acesso(grupo_id, usuario_id, conta, papel=None):
    with futebol.SessionLocal.begin() as session:
        administrar(session, conta, grupo_id)
        if conta.id == usuario_id:
            raise futebol.Conflito('Você não pode alterar ou remover seu próprio acesso.')
        acesso = session.scalar(select(GroupAccess).where(
            GroupAccess.account_id == usuario_id, GroupAccess.group_id == grupo_id))
        if not acesso:
            raise futebol.NaoEncontrado('Acesso não encontrado.')
        if papel:
            acesso.permission = papel
        else:
            session.delete(acesso)


@router.patch('/grupos/{grupo_id}/acessos/{usuario_id}', status_code=204)
def modificar(grupo_id: int, usuario_id: int, entrada: Permissao, conta=Depends(exigir_conta)):
    alterar_acesso(grupo_id, usuario_id, conta, entrada.papel)


@router.delete('/grupos/{grupo_id}/acessos/{usuario_id}', status_code=204)
def remover(grupo_id: int, usuario_id: int, conta=Depends(exigir_conta)):
    alterar_acesso(grupo_id, usuario_id, conta)


@router.get('/grupos/{grupo_id}/convite')
def estado_convite(grupo_id: int, conta=Depends(exigir_conta)):
    with futebol.SessionLocal() as session:
        conferir_acesso(session, conta.id, grupo_id, 'administrador')
        convite = session.scalar(select(GroupInvite.id).where(GroupInvite.group_id == grupo_id))
        return dict(ativo=convite is not None)


@router.post('/grupos/{grupo_id}/convite', status_code=201)
def criar_convite(grupo_id: int, conta=Depends(exigir_conta)):
    with futebol.SessionLocal.begin() as session:
        administrar(session, conta, grupo_id)
        convite = session.scalar(select(GroupInvite).where(GroupInvite.group_id == grupo_id))
        token = secrets.token_urlsafe(32)
        if convite:
            convite.token_hash = resumo(token)
        else:
            session.add(GroupInvite(group_id=grupo_id, token_hash=resumo(token)))
        return dict(token=token)


@router.delete('/grupos/{grupo_id}/convite', status_code=204)
def revogar_convite(grupo_id: int, conta=Depends(exigir_conta)):
    with futebol.SessionLocal.begin() as session:
        administrar(session, conta, grupo_id)
        session.execute(delete(GroupInvite).where(GroupInvite.group_id == grupo_id))


@router.post('/convites/aceitar')
def aceitar_convite(entrada: Convite, conta=Depends(exigir_conta)):
    token_hash = resumo(entrada.token.get_secret_value())
    with futebol.SessionLocal.begin() as session:
        # A mesma ordem de bloqueio de administrar() evita corridas com a revogação.
        grupo_id = session.scalar(select(GroupInvite.group_id).where(GroupInvite.token_hash == token_hash))
        if grupo_id is None:
            raise futebol.NaoEncontrado('Convite inválido ou revogado.')
        grupo = session.get(FootballGroup, grupo_id, with_for_update=True)
        convite = session.scalar(select(GroupInvite).where(
            GroupInvite.group_id == grupo_id, GroupInvite.token_hash == token_hash).with_for_update())
        if not grupo or not convite:
            raise futebol.NaoEncontrado('Convite inválido ou revogado.')
        acesso = session.scalar(select(GroupAccess).where(
            GroupAccess.group_id == grupo_id, GroupAccess.account_id == conta.id).with_for_update())
        if not acesso:
            acesso = GroupAccess(group_id=grupo_id, account_id=conta.id, permission='consulta')
            session.add(acesso)
        return dict(id=grupo.id, nome=grupo.name, papel=acesso.permission)
