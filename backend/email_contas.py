"""Confirmação do endereço antes do cadastro e recuperação de senha."""
from collections import deque
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import hashlib
import hmac
import logging
import os
import secrets
import smtplib
import ssl
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request
from sqlalchemy import delete, select

import futebol
from models import Account, EmailChallenge

JANELA = 900
MAX_ERROS = 5
_lock = Lock()
_eventos = {}


def habilitado():
    return os.getenv('EMAIL_ENABLED') == '1'


def validar_configuracao():
    producao = os.getenv('APP_ENV') == 'production'
    if producao and (not habilitado() or os.getenv('COOKIE_SECURE') != '1'):
        raise RuntimeError('Produção exige confirmação de e-mail e cookies seguros.')
    if not habilitado():
        return
    if (not os.getenv('SMTP_HOST') or not os.getenv('SMTP_FROM')
            or len(os.getenv('EMAIL_SECRET', '')) < 32):
        raise RuntimeError('Confira SMTP_HOST, SMTP_FROM e EMAIL_SECRET.')
    modo = os.getenv('SMTP_SECURITY', 'starttls')
    if modo not in ('ssl', 'starttls', 'local') or (
            modo == 'local' and (producao or os.getenv('SMTP_HOST') not in ('mailpit', '127.0.0.1', 'localhost'))):
        raise RuntimeError('Transporte SMTP inválido para este ambiente.')
    if bool(os.getenv('SMTP_USER')) != bool(os.getenv('SMTP_PASSWORD')):
        raise RuntimeError('Configure usuário e senha SMTP em conjunto.')
    if os.getenv('OUTLOOK_CLIENT_ID'):
        if (os.getenv('SMTP_HOST') != 'smtp-mail.outlook.com' or modo != 'starttls'
                or os.getenv('SMTP_USER') or os.getenv('SMTP_PASSWORD')):
            raise RuntimeError('Para Outlook pessoal use STARTTLS e autorização Microsoft.')
    elif os.getenv('SMTP_HOST') == 'smtp-mail.outlook.com':
        raise RuntimeError('Configure OUTLOOK_CLIENT_ID e autorize a conta.')


def limitar(request: Request, finalidade: str, email: str, limite: int):
    """Janela deslizante para uma instância da API com um processo."""
    ip = request.client.host if request.client else 'local'
    chave = hashlib.sha256(email.lower().encode()).digest()
    agora = monotonic()
    with _lock:
        for k, fila in list(_eventos.items()):
            if fila[-1] <= agora - JANELA:
                del _eventos[k]
        for origem, total in ((ip, limite * 5), (chave, limite)):
            fila = _eventos.setdefault((finalidade, origem), deque())
            while fila and fila[0] <= agora - JANELA:
                fila.popleft()
            if len(fila) >= total:
                raise HTTPException(429, 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
                                    headers={'Retry-After': str(int(fila[0] + JANELA - agora) + 1)})
            fila.append(agora)


def _hash(email, finalidade, codigo):
    segredo = os.environ['EMAIL_SECRET'].encode()
    return hmac.new(segredo, f'{finalidade}:{email}:{codigo}'.encode(), 'sha256').hexdigest()


def enviar(email, finalidade, codigo):
    acao = 'confirmar seu cadastro' if finalidade == 'cadastro' else 'redefinir sua senha'
    msg = EmailMessage()
    msg['From'] = os.environ['SMTP_FROM']
    msg['To'] = email
    msg['Subject'] = f'Fut Manager — código para {acao}'
    msg.set_content(f'Use {codigo} para {acao} no Fut Manager. O código vale por 15 minutos.\n'
                    'Se você não solicitou este código, ignore a mensagem. Não o compartilhe.')
    host = os.environ['SMTP_HOST']
    modo = os.getenv('SMTP_SECURITY', 'starttls')
    porta = int(os.getenv('SMTP_PORT', '465' if modo == 'ssl' else '587'))
    contexto = ssl.create_default_context()
    smtp = (smtplib.SMTP_SSL(host, porta, timeout=10, context=contexto) if modo == 'ssl'
            else smtplib.SMTP(host, porta, timeout=10))
    with smtp:
        if modo == 'starttls':
            smtp.starttls(context=contexto)
        if os.getenv('OUTLOOK_CLIENT_ID'):
            from outlook import autenticar_smtp
            autenticar_smtp(smtp)
        elif os.getenv('SMTP_USER'):
            smtp.login(os.environ['SMTP_USER'], os.environ['SMTP_PASSWORD'])
        smtp.send_message(msg)


def emitir(email, finalidade):
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    codigo = f'{secrets.randbelow(100_000_000):08d}'
    with futebol.SessionLocal.begin() as session:
        existe = session.scalar(select(Account.id).where(Account.email == email))
        if (existe is None) != (finalidade == 'cadastro'):
            return
        session.execute(delete(EmailChallenge).where(EmailChallenge.expires_at <= agora))
        session.execute(delete(EmailChallenge).where(
            EmailChallenge.email == email, EmailChallenge.purpose == finalidade))
        session.add(EmailChallenge(email=email, purpose=finalidade, attempts=0,
                                   code_hash=_hash(email, finalidade, codigo),
                                   expires_at=agora + timedelta(seconds=JANELA)))
    try:
        enviar(email, finalidade, codigo)
    except (OSError, ValueError, RuntimeError, smtplib.SMTPException):
        logging.getLogger(__name__).error('Falha na entrega SMTP. Confira o serviço de e-mail.')


def consumir(session, email, finalidade, codigo):
    registro = session.scalar(select(EmailChallenge).where(
        EmailChallenge.email == email, EmailChallenge.purpose == finalidade).with_for_update())
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    if not registro or registro.expires_at <= agora or registro.attempts >= MAX_ERROS:
        return False
    if not hmac.compare_digest(registro.code_hash, _hash(email, finalidade, codigo)):
        registro.attempts += 1
        return False
    session.delete(registro)
    return True
