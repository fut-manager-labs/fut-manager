import os
import unittest
from datetime import timedelta
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from sqlalchemy import select

import contas
import email_contas
import outlook
import test_api
from main import app
from models import EmailChallenge


class EmailTests(unittest.TestCase):
    def setUp(self):
        test_api.ApiTests.setUp(self)
        ambiente = patch.dict(os.environ, EMAIL_ENABLED='1', EMAIL_SECRET='a' * 48,
                              SMTP_HOST='mailpit', SMTP_SECURITY='local', SMTP_FROM='teste@example.com')
        ambiente.start()
        self.addCleanup(ambiente.stop)
        envio = patch.object(email_contas, 'enviar')
        self.enviar = envio.start()
        self.addCleanup(envio.stop)
        self.dados = dict(email='ana@example.com', senha='senha07', nome='Ana')

    def pedir(self, finalidade='cadastro', email=None):
        resposta = self.client.post('/auth/codigo', json=dict(
            email=email or self.dados['email'], finalidade=finalidade))
        self.assertEqual(resposta.status_code, 202)
        return resposta.json()

    def cadastrar(self, codigo):
        return self.client.post('/auth/cadastro', json={**self.dados, 'codigo_email': codigo})

    def test_codigo_email_uso_unico_reenvio_e_sessoes(self):
        self.assertTrue(self.client.get('/auth/sessao').json()['email_ativo'])
        self.assertEqual(self.cadastrar('').status_code, 422)
        with patch('email_contas.secrets.randbelow', side_effect=[1, 2]):
            self.pedir()
            self.pedir()
        self.assertEqual(self.cadastrar('00000001').status_code, 422)
        self.assertEqual(self.cadastrar('00000002').status_code, 201)
        self.assertEqual(self.cadastrar('00000002').status_code, 422)
        self.assertEqual(self.client.get('/grupos').status_code, 200)
        self.pedir('recuperacao')
        codigo = self.enviar.call_args.args[2]
        with TestClient(app) as outro:
            dados = dict(email=self.dados['email'], senha='outra07', codigo_email=codigo)
            self.assertEqual(outro.post('/auth/redefinir', json=dados).status_code, 204)
            self.assertEqual(outro.post('/auth/redefinir', json=dados).status_code, 422)
            self.assertEqual(outro.get('/grupos').status_code, 401)
        self.assertEqual(self.client.get('/grupos').status_code, 401)
        del dados['codigo_email']
        self.assertEqual(self.client.post('/auth/login', json=dict(dados, senha='senha07')).status_code, 401)
        self.assertEqual(self.client.post('/auth/login', json=dados).status_code, 200)

    def test_validade_finalidade_e_tentativas(self):
        self.pedir()
        codigo = self.enviar.call_args.args[2]
        with self.sessions.begin() as session:
            registro = session.scalar(select(EmailChallenge))
            self.assertNotEqual(registro.code_hash, codigo)
            registro.expires_at = contas.agora() - timedelta(seconds=1)
        self.assertEqual(self.cadastrar(codigo).status_code, 422)
        self.pedir()
        codigo = self.enviar.call_args.args[2]
        pedido = dict(email=self.dados['email'], senha='outro07', codigo_email=codigo)
        self.assertEqual(self.client.post('/auth/redefinir', json=pedido).status_code, 422)
        for _ in range(5):
            self.assertEqual(self.cadastrar('errado').status_code, 422)
        self.assertEqual(self.cadastrar(codigo).status_code, 422)

    def test_resposta_generica_e_bloqueio_de_envios(self):
        resposta = self.pedir('recuperacao')
        self.enviar.assert_not_called()
        self.assertEqual(resposta, self.pedir('recuperacao', 'admin@example.com'))
        self.enviar.assert_called_once()
        for _ in range(3):
            self.pedir()
        rota = '/auth/codigo'
        dados = dict(email='ANA@example.com', finalidade='recuperacao')
        resposta = self.client.post(rota, json=dados)
        self.assertEqual(resposta.status_code, 429)
        self.assertIn('retry-after', resposta.headers)
        with patch('email_contas.monotonic', return_value=email_contas.monotonic() + 901):
            self.assertEqual(self.client.post(rota, json=dados).status_code, 202)

    def test_producao_recusa_smtp_sem_tls(self):
        with patch.dict(os.environ, APP_ENV='production', COOKIE_SECURE='1'):
            with self.assertRaises(RuntimeError):
                email_contas.validar_configuracao()
            with patch.dict(os.environ, SMTP_SECURITY='ssl'):
                email_contas.validar_configuracao()

    def test_outlook_smtp_usa_oauth_sem_senha(self):
        smtp = Mock()
        with patch.dict(os.environ, OUTLOOK_CLIENT_ID='cliente-teste', SMTP_SECURITY='starttls',
                        SMTP_HOST='smtp-mail.outlook.com', SMTP_USER='', SMTP_PASSWORD=''):
            email_contas.validar_configuracao()
            with patch.object(outlook, 'obter_token', return_value='token-teste'):
                outlook.autenticar_smtp(smtp)
            mecanismo, resposta = smtp.auth.call_args.args
            self.assertEqual(mecanismo, 'XOAUTH2')
            self.assertEqual(resposta(), 'user=teste@example.com\x01auth=Bearer token-teste\x01\x01')
            self.assertEqual(resposta(b'erro'), '')
            smtp.login.assert_not_called()

    def test_limite_login_por_ip_mesmo_trocando_email(self):
        request = Mock()
        request.client.host = '127.0.0.1'
        for i in range(5):
            email_contas.limitar(request, 'login', f'pessoa{i}@example.com', 1)
        with self.assertRaises(email_contas.HTTPException) as erro:
            email_contas.limitar(request, 'login', 'outra@example.com', 1)
        self.assertEqual(erro.exception.status_code, 429)
