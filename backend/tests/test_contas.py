import unittest
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

import contas
import test_api
from main import app
from models import Account, FirstAccess, GroupAccess, LoginSession


class ContasTests(unittest.TestCase):
    def setUp(self):
        test_api.ApiTests.setUp(self)
        self.outro = TestClient(app)
        self.addCleanup(self.outro.close)
        self.dados = dict(nome='Ana', email='ana@example.com', senha='minha-senha-de-teste')

    def cadastrar(self):
        resposta = self.outro.post('/auth/cadastro', json=self.dados)
        self.assertEqual(resposta.status_code, 201, resposta.text)
        return resposta.json()['id']

    def test_primeiro_acesso_exige_codigo_e_so_pode_ocorrer_uma_vez(self):
        with self.sessions.begin() as session:
            session.execute(delete(LoginSession))
            session.execute(delete(GroupAccess))
            session.execute(delete(Account))
            session.get(FirstAccess, 1).code_hash = contas.resumo('primeiro-codigo')
        self.assertTrue(self.outro.get('/auth/sessao').json()['primeiro_acesso'])
        for codigo in ('errado', ''):
            resposta = self.outro.post('/auth/cadastro', json=dict(self.dados, codigo=codigo))
            self.assertEqual(resposta.status_code, 403)
        dados = dict(self.dados, senha='teste07', codigo='primeiro-codigo')
        self.assertEqual(self.outro.post('/auth/cadastro', json=dados).status_code, 201)
        self.assertEqual(self.outro.get('/grupos').json()[0]['papel'], 'administrador')
        self.assertFalse(self.outro.get('/auth/sessao').json()['primeiro_acesso'])
        self.assertEqual(self.client.post('/auth/cadastro', json=dict(dados, email='b@example.com')).status_code, 409)

    def test_login_logout_expiracao_e_privacidade(self):
        for rota in ('/grupos', '/atletas', '/times', '/partidas', '/funcoes', '/posicoes', '/grupos/1/acessos'):
            self.assertEqual(self.outro.get(rota).status_code, 401)
        ident = self.cadastrar()
        cookie = self.outro.cookies.get(contas.COOKIE)
        self.assertEqual(self.outro.get('/grupos').json(), [])
        with self.sessions() as session:
            self.assertNotIn(self.dados['senha'], session.get(Account, ident).password_hash)
            registro = session.scalar(select(LoginSession).where(LoginSession.account_id == ident))
            self.assertEqual(registro.token_hash, contas.resumo(cookie))
        self.assertEqual(self.outro.post('/auth/logout').status_code, 204)
        self.outro.cookies.set(contas.COOKIE, cookie, domain="testserver.local", path="/")
        self.assertEqual(self.outro.get('/grupos').status_code, 401)
        dados = dict(email=self.dados['email'].upper(), senha=self.dados['senha'])
        self.assertEqual(self.outro.post('/auth/login', json=dict(dados, senha='errada')).status_code, 401)
        login = self.outro.post('/auth/login', json=dados)
        self.assertEqual(login.status_code, 200)
        self.assertEqual(set(login.json()), {'id', 'nome', 'email'})
        self.assertIn('httponly', login.headers['set-cookie'].lower())
        self.assertIn('samesite=strict', login.headers['set-cookie'].lower())
        self.assertNotEqual(cookie, self.outro.cookies.get(contas.COOKIE))
        with self.sessions.begin() as session:
            registro = session.scalar(select(LoginSession).where(LoginSession.account_id == ident))
            registro.expires_at = contas.agora() - timedelta(seconds=1)
        self.assertEqual(self.outro.get('/grupos').status_code, 401)

    def test_validacao_nao_expoe_senha_ou_codigo(self):
        dados = dict(self.dados, senha='curta6', codigo='privado')
        resposta = self.outro.post('/auth/cadastro', json=dados)
        self.assertEqual(resposta.status_code, 422)
        self.assertNotIn('curta6', resposta.text)
        self.assertNotIn('privado', resposta.text)
        self.cadastrar()
        duplicado = dict(self.dados, email='ANA@example.com')
        self.assertEqual(self.client.post('/auth/cadastro', json=duplicado).status_code, 409)
        self.assertEqual(self.client.post('/auth/logout', headers={'Origin': 'https://outro.example'}).status_code, 403)
        self.assertEqual(self.client.get('/grupos').status_code, 200)

    def test_papeis_por_grupo_e_revogacao_imediata(self):
        ident = self.cadastrar()
        grupo = self.outro.post('/grupos', json={'nome': 'Terça'}).json()
        self.assertEqual(grupo['papel'], 'administrador')
        self.assertEqual(self.outro.get('/atletas').status_code, 404)
        acessos = '/grupos/1/acessos'
        membro = f'{acessos}/{ident}'
        dados = dict(email=self.dados['email'], papel='consulta')
        self.assertEqual(self.client.post(acessos, json=dados).status_code, 201)
        self.assertEqual(self.client.post(acessos, json=dados).status_code, 409)
        self.assertEqual(self.client.delete(acessos+'/1').status_code, 409)
        self.assertEqual(self.client.patch(acessos+'/1', json={'papel': 'consulta'}).status_code, 409)
        self.assertEqual(self.outro.get('/atletas').status_code, 200)
        self.assertEqual(self.outro.get(acessos).status_code, 403)
        atleta = dict(nome='Goleiro', posicao_id=1, rating_inicial=7)
        self.assertEqual(self.outro.post('/atletas', json=atleta).status_code, 403)
        self.assertEqual(self.outro.post('/times/sorteio', json={}).status_code, 403)
        self.assertEqual(self.client.patch(membro, json={'papel': 'organizador'}).status_code, 204)
        perfil = self.outro.post('/atletas', json=atleta)
        self.assertEqual(perfil.status_code, 201)
        self.assertEqual(self.outro.patch('/grupos/1', json={'nome':'Outro'}).status_code, 403)
        for url in ('/atletas/1','/times/1','/partidas/1',acessos+'/1'):
            self.assertEqual(self.outro.delete(url).status_code, 403)
        self.assertEqual(self.outro.post('/atletas/exclusao', json={'ids':[1]}).status_code, 403)
        vinculo = dict(grupo_destino_id=grupo['id'], rating_inicial=7)
        self.assertEqual(self.client.post('/atletas/1/vinculos', json=vinculo).status_code, 404)
        self.assertEqual(self.client.delete(membro).status_code, 204)
        self.assertEqual(self.outro.get('/atletas').status_code, 404)
        self.assertEqual(self.outro.get('/grupos').json(), [grupo])
        self.assertEqual(self.client.get('/atletas').json(), [perfil.json()])
