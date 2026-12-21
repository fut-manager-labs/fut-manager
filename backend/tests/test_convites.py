import unittest

from fastapi.testclient import TestClient
from sqlalchemy import select

import contas
import test_api
from main import app
from migrate_invites import migrate
from models import GroupAccess, GroupInvite


class ConviteTests(unittest.TestCase):
    rota = '/grupos/1/convite'

    def setUp(self):
        test_api.ApiTests.setUp(self)
        self.outro = TestClient(app)
        self.addCleanup(self.outro.close)

    def criar(self):
        resposta = self.client.post(self.rota)
        self.assertEqual(resposta.status_code, 201, resposta.text)
        return resposta.json()['token']

    def cadastrar(self):
        resposta = self.outro.post('/auth/cadastro', json={
            'nome': 'Bia', 'email': 'bia@example.com', 'senha': 'teste07'})
        self.assertEqual(resposta.status_code, 201)
        return resposta.json()['id']

    def aceitar(self, token, **extras):
        return self.outro.post('/convites/aceitar', json=dict(token=token, **extras))

    def test_migracao_repetida_e_segredo_exibido_so_ao_gerar(self):
        GroupInvite.__table__.drop(self.engine)
        migrate(self.engine)
        self.assertEqual(self.client.get(self.rota).json(), {'ativo': False})
        token = self.criar()
        migrate(self.engine)
        self.assertEqual(self.client.get(self.rota).json(), {'ativo': True})
        with self.sessions() as session:
            self.assertEqual(session.scalar(select(GroupInvite.token_hash)), contas.resumo(token))
        self.assertEqual(self.aceitar(token).status_code, 401)
        self.assertEqual(self.outro.get(self.rota).status_code, 401)
        self.assertEqual(self.outro.post(self.rota).status_code, 401)
        self.assertEqual(self.outro.delete(self.rota).status_code, 401)

    def test_vinculo_restrito_ao_grupo_preserva_permissoes(self):
        self.client.post('/grupos', json={'nome': 'Outro futebol'})
        token = self.criar()
        ident = self.cadastrar()
        self.assertEqual(self.outro.get(self.rota).status_code, 404)
        for extra in ({'papel': 'administrador'}, {'grupo_id': 2}):
            self.assertEqual(self.aceitar(token, **extra).status_code, 422)
        self.assertEqual(self.outro.get('/grupos').json(), [])
        for papel in ('consulta', 'organizador'):
            if papel == 'organizador':
                self.client.patch(f'/grupos/1/acessos/{ident}', json={'papel': papel})
            esperado = dict(id=1, nome='Futebol da semana', papel=papel)
            self.assertEqual(self.aceitar(token).json(), esperado)
            self.assertEqual(self.outro.get('/grupos').json(), [esperado])
            for metodo in ('GET', 'POST', 'DELETE'):
                self.assertEqual(self.outro.request(metodo, self.rota).status_code, 403)
        admin = self.client.post('/convites/aceitar', json={'token': token})
        self.assertEqual(admin.json()['papel'], 'administrador')
        with self.sessions() as session:
            self.assertEqual(len(session.scalars(select(GroupAccess).where(
                GroupAccess.account_id == ident)).all()), 1)

    def test_login_substituicao_e_revogacao_nao_removem_membros(self):
        self.cadastrar()
        self.outro.post('/auth/logout')
        anterior = self.criar()
        atual = self.criar()
        self.outro.post('/auth/login', json={'email': 'bia@example.com', 'senha': 'teste07'})
        self.assertEqual(self.aceitar(anterior).status_code, 404)
        self.assertEqual(self.aceitar('x' * 43).status_code, 404)
        self.assertEqual(self.outro.get('/grupos').json(), [])
        grupo = self.aceitar(atual).json()
        self.assertEqual(grupo['papel'], 'consulta')
        self.assertEqual(self.client.delete(self.rota).status_code, 204)
        self.assertEqual(self.client.get(self.rota).json(), {'ativo': False})
        self.assertEqual(self.aceitar(atual).status_code, 404)
        self.assertEqual(self.outro.get('/grupos').json(), [grupo])
