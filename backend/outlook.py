"""Autorização delegada de envio de e-mail pelo Outlook pessoal."""
import os
from pathlib import Path
from threading import Lock

import msal

SCOPES = ['https://outlook.office.com/SMTP.Send']
CACHE = Path(os.environ.get('OUTLOOK_CACHE', Path(__file__).with_name('.outlook-cache')))
LOCK = Lock()


def obter_token(interativo=False):
    cache = msal.SerializableTokenCache()
    if CACHE.exists():
        cache.deserialize(CACHE.read_text(encoding='utf-8'))
    cliente = msal.PublicClientApplication(
        os.environ['OUTLOOK_CLIENT_ID'], authority='https://login.microsoftonline.com/consumers',
        token_cache=cache, timeout=12)
    if interativo:
        fluxo = cliente.initiate_device_flow(scopes=SCOPES)
        if 'user_code' not in fluxo:
            raise RuntimeError('Confira o registro do aplicativo para contas Microsoft pessoais.')
        print(fluxo['message'], flush=True)
        resultado = cliente.acquire_token_by_device_flow(fluxo)
    else:
        contas = cliente.get_accounts(username=os.environ['SMTP_FROM'])
        resultado = cliente.acquire_token_silent(SCOPES, account=contas[0]) if contas else None
    if not resultado or not resultado.get('access_token'):
        raise RuntimeError('Autorize o remetente com python outlook.py.')
    if not cliente.get_accounts(username=os.environ['SMTP_FROM']):
        raise RuntimeError('A conta autorizada precisa corresponder ao SMTP_FROM.')
    if cache.has_state_changed:
        temporario = CACHE.with_name(CACHE.name + '.tmp')
        with temporario.open('w', encoding='utf-8') as arquivo:
            temporario.chmod(0o600)
            arquivo.write(cache.serialize())
        temporario.replace(CACHE)
    return resultado['access_token']


def autenticar_smtp(smtp):
    with LOCK:
        token = obter_token()
    remetente = os.environ['SMTP_FROM']
    def resposta(desafio=None):
        if desafio is not None:
            return ''
        return f'user={remetente}\x01auth=Bearer {token}\x01\x01'
    smtp.ehlo()
    smtp.auth('XOAUTH2', resposta)


if __name__ == '__main__':
    os.umask(0o077)
    obter_token(interativo=True)
    print('Conta autorizada para envio. Mantenha o cache privado.')
