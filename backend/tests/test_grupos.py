"""Isolamento por grupo nas operações da API."""
import unittest

import test_api
from models import MatchHistory, User


class GrupoTests(unittest.TestCase):
    setUp = test_api.ApiTests.setUp
    criar_atleta = test_api.ApiTests.criar_atleta
    preparar_times = test_api.ApiTests.preparar_times
    preparar_partida = test_api.ApiTests.preparar_partida

    def criar_grupo(self):
        grupo = self.client.post('/grupos', json={'nome': '  Quinta  '})
        self.assertEqual(grupo.status_code, 201)
        self.assertEqual(grupo.json(), dict(id=2, nome='Quinta', papel='administrador'))

    def test_grupos_validacao_e_renomeacao(self):
        self.criar_grupo()
        self.assertEqual(self.client.post('/grupos', json={'nome': 'Quinta'}).status_code, 409)
        self.assertEqual(self.client.post('/grupos', json={'nome': ' '}).status_code, 422)
        self.assertEqual(self.client.patch('/grupos/1', json={'nome': 'Quinta'}).status_code, 409)
        self.assertEqual(self.client.patch('/grupos/1', json={'nome': 'Terça'}).status_code, 200)
        self.assertEqual(self.client.get('/grupos').json(), [
            dict(id=1, nome='Terça', papel='administrador'), dict(id=2, nome='Quinta', papel='administrador')])
        self.assertEqual(self.client.get('/atletas?grupo_id=99').status_code, 404)
        self.assertEqual(self.client.get('/times?grupo_id=0').status_code, 422)

    def test_categoria_independente_e_preserva_rating(self):
        self.criar_grupo()
        dados = dict(nome='Ana', posicao_id=1, rating_inicial=8, categoria='mensalista')
        resposta = self.client.post('/atletas', json=dados)
        self.assertEqual(resposta.status_code, 201)
        perfil = resposta.json()
        self.assertEqual(perfil['categoria'], 'mensalista')
        url = f"/atletas/{perfil['id']}"
        novo = self.client.post(url+'/vinculos', json=dict(grupo_destino_id=2, rating_inicial=7))
        self.assertEqual(novo.json()['categoria'], 'avulso')
        editado = self.client.patch(url, json={'categoria': 'avulso'})
        self.assertEqual(editado.json(), dict(perfil, categoria='avulso'))
        outro = self.client.patch(f"/atletas/{novo.json()['id']}?grupo_id=2", json={'categoria':'mensalista'})
        self.assertEqual(outro.json()['categoria'], 'mensalista')
        self.assertEqual(self.client.get('/atletas').json()[0]['categoria'], 'avulso')
        self.assertEqual(self.client.get('/atletas?grupo_id=2').json()[0]['categoria'], 'mensalista')

    def test_categoria_padrao_e_validacao(self):
        ident = self.criar_atleta()
        url = f'/atletas/{ident}'
        self.assertEqual(self.client.get(url).json()['categoria'], 'avulso')
        for invalido in ('outro', None, '', 1):
            self.assertEqual(self.client.patch(url, json={'categoria': invalido}).status_code, 422)
            resposta = self.client.post('/atletas', json=dict(nome='Bia', posicao_id=6,
                                         rating_inicial=7, categoria=invalido))
            self.assertEqual(resposta.status_code, 422)
        self.criar_grupo()
        outro = self.client.post(url+'/vinculos', json=dict(grupo_destino_id=2, rating_inicial=5,
                                                            categoria='mensalista'))
        self.assertEqual(outro.json()['categoria'], 'mensalista')
        self.assertEqual(self.client.get(url).json()['categoria'], 'avulso')

    def test_vinculo_independente(self):
        self.criar_grupo()
        ident = self.criar_atleta(posicao=1)
        path = f'/atletas/{ident}/vinculos'
        dados = dict(grupo_destino_id=2, rating_inicial=4)
        self.assertEqual(self.client.post(path+'?grupo_id=2', json=dados).status_code, 404)
        self.assertEqual(self.client.post(path, json=dict(dados, grupo_destino_id=55)).status_code, 404)
        novo = self.client.post(path, json=dados)
        self.assertEqual(novo.status_code, 201)
        perfil = novo.json()
        self.assertEqual(perfil['rating'], 4)
        self.assertEqual(perfil['posicao_id'], 1)
        self.assertEqual(self.client.post(path, json=dados).status_code, 409)
        with self.sessions() as session:
            self.assertEqual(session.get(User, ident).person_key, session.get(User, perfil['id']).person_key)
        url = f"/atletas/{perfil['id']}?grupo_id=2"
        self.assertEqual(self.client.patch(url, json={'posicao_id': 6}).json()['posicao_id'], 6)
        self.assertEqual(self.client.get(f'/atletas/{ident}').json()['posicao_id'], 1)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get('/atletas?grupo_id=2').json(), [])
        self.assertEqual(self.client.get('/atletas').json()[0]['rating'], 8)

    def test_bloqueia_leitura_alteracao_e_exclusao_cruzadas(self):
        ids, times, partida = self.preparar_partida()
        self.criar_grupo()
        sufixo = '?grupo_id=2'
        for recurso, ident in [('atletas', ids[0]), ('times', times[0]['id']), ('partidas', partida)]:
            self.assertEqual(self.client.get('/'+recurso+sufixo).json(), [])
            path = f'/{recurso}/{ident}'+sufixo
            self.assertEqual(self.client.get(path).status_code, 404)
            self.assertEqual(self.client.delete(path).status_code, 404)
        self.assertEqual(self.client.get(f'/partidas/{partida}/times'+sufixo).status_code, 404)
        self.assertEqual(self.client.patch(f'/atletas/{ids[0]}'+sufixo, json={'nome': 'X'}).status_code, 404)
        lote = self.client.post('/atletas/exclusao'+sufixo, json={'ids': ids}).json()
        self.assertFalse(any(a['excluido'] for a in lote))
        self.assertEqual(self.client.put(f'/partidas/{partida}/avaliacoes/{ids[0]}'+sufixo,
                                         json={'nota': 9}).status_code, 404)
        self.assertEqual(len(self.client.get('/atletas').json()), 4)
        self.assertEqual(len(self.client.get('/times').json()), 2)
        self.assertEqual(len(self.client.get('/partidas').json()), 1)

    def test_sorteio_confirmacao_partida_e_avaliacao_no_grupo(self):
        ids, times, partida = self.preparar_partida()
        self.criar_grupo()
        goleiros = [self.client.post('/atletas?grupo_id=2', json=dict(
            nome=nome, posicao_id=1, rating_inicial=6)).json()['id'] for nome in ['Ana', 'Bia']]
        nomes = ['A', 'B']
        for dupla, status in [([goleiros[0], ids[0]], 404), (goleiros, 200)]:
            sorteio = self.client.post('/times/sorteio?grupo_id=2', json=dict(atleta_ids=dupla, nomes=nomes))
            self.assertEqual(sorteio.status_code, status)
            confirmar = self.client.post('/times/confirmacao?grupo_id=2', json=dict(
                confirmado=True, times=[dict(nome=n, atleta_ids=[i]) for n, i in zip(nomes, dupla)]))
            self.assertEqual(confirmar.status_code, 201 if status == 200 else 404)
        a, b = confirmar.json()
        dados = dict(time1_id=a['id'], time2_id=times[0]['id'], data='2026-12-17', gols1=1, gols2=0)
        self.assertEqual(self.client.post('/partidas?grupo_id=2', json=dados).status_code, 404)
        jogo = self.client.post('/partidas?grupo_id=2', json=dict(dados, time2_id=b['id'])).json()
        self.assertTrue(jogo['vale_pontos'])
        self.assertEqual(self.client.get('/partidas?grupo_id=2').json(), [jogo])
        url = f"/partidas/{jogo['id']}/avaliacoes/"
        self.assertEqual(self.client.put(url+str(ids[0])+'?grupo_id=2', json={'nota': 8}).status_code, 404)
        self.assertEqual(self.client.put(url+str(goleiros[0])+'?grupo_id=2', json={'nota': 8}).json()['rating'], 7)
        with self.sessions.begin() as session:
            session.get(MatchHistory, partida).counts_for_standings = 0
        self.client.put(f'/partidas/{partida}/avaliacoes/{ids[0]}', json={'nota': 10})
        self.assertFalse(self.client.get('/partidas').json()[0]['vale_pontos'])
        self.assertEqual(len(self.client.get('/times?grupo_id=2').json()), 2)
        self.assertEqual(len(self.client.get('/times').json()), 2)
