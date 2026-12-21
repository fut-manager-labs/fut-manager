from copy import deepcopy
import unittest
from unittest.mock import patch

from sqlalchemy import select
from sqlalchemy.exc import OperationalError

import futebol
import test_api
from models import GroupAccess, MatchPlayer, Position


class ResultadosTests(unittest.TestCase):
    setUp = test_api.ApiTests.setUp
    criar_atleta = test_api.ApiTests.criar_atleta
    preparar_times = test_api.ApiTests.preparar_times

    def jogo(self):
        _, times = self.preparar_times()
        a, b = times
        p, q = [m['id'] for m in a['atletas']]
        r, ausente = [m['id'] for m in b['atletas']]
        dados = dict(data='2026-12-20', time1_id=a['id'], time2_id=b['id'], gols1=2, gols2=1,
                     participantes=[dict(atleta_id=p, time_id=a['id'], gols=2, nota=9),
                                    dict(atleta_id=q, time_id=a['id'], assistencias=2),
                                    dict(atleta_id=r, time_id=b['id'], gols=1)])
        return dados, ausente

    def test_posicoes_e_notas_na_confirmacao(self):
        with self.sessions.begin() as session:
            for i, titulo in [(2,'Zagueiro'),(3,'Atacante'),(4,'Lateral'),(5,'Meio-campo')]:
                session.add(Position(id=i, position_title=titulo))
        times = [dict(nome=nome, atleta_ids=[self.criar_atleta(str(i), i, i + 0.5)
                                             for i in [6, 3, 4, 5, 2, 1]]) for nome in ('A','B')]
        previa = self.client.post('/times/sorteio', json=dict(
            nomes=['A','B'], atleta_ids=times[0]['atleta_ids'] + times[1]['atleta_ids'])).json()
        for t in previa['times']:
            for p in t['atletas']:
                self.assertEqual(p['rating'], p['posicao_id'] + 0.5)
        resposta = self.client.post('/times/confirmacao', json=dict(confirmado=True, times=times))
        for t in resposta.json():
            self.assertEqual([p['posicao_id'] for p in t['atletas']], [1, 2, 4, 5, 3, 6])
            self.assertEqual([p['rating'] for p in t['atletas']], [1.5, 2.5, 4.5, 5.5, 3.5, 6.5])

    def test_registro_correcao_e_exclusao(self):
        dados, ausente = self.jogo()
        id_atleta = dados['participantes'][0]['atleta_id']
        atleta = f'/atletas/{id_atleta}'
        inicial = self.client.get(atleta).json()['rating']
        resposta = self.client.post('/partidas', json=dados)
        self.assertEqual(resposta.status_code, 201, resposta.text)
        jogo = resposta.json()
        url = f"/partidas/{jogo['id']}"
        self.assertTrue(jogo['vale_pontos'])
        self.assertEqual(len(jogo['participantes']), 3)
        self.assertEqual(jogo['participantes'][1]['assistencias'], 2)
        self.assertEqual(self.client.get(atleta).json()['rating'], (inicial+9)/2)
        self.assertEqual(self.client.put(f'{url}/avaliacoes/{ausente}', json={'nota': 3}).status_code, 422)
        self.assertEqual(sum(len(t['atletas']) for t in self.client.get(url+'/times').json()), 3)
        self.assertEqual(sum(len(t['atletas']) for t in self.client.get('/times').json()), 4)
        dados['participantes'][0].update(nota=7, gols=1)
        dados['participantes'][1]['assistencias'] = 1
        dados.update(gols1=1, data='2026-12-21')
        editado = self.client.put(url, json=dados)
        self.assertEqual(editado.status_code, 200, editado.text)
        self.assertEqual(editado.json()['times'][0]['gols'], 1)
        self.assertEqual(editado.json()['data'], '2026-12-21')
        self.assertEqual(self.client.get(atleta).json()['rating'], (inicial+7)/2)
        self.assertEqual(len(self.client.get('/partidas').json()), 1)
        dados['participantes'].pop(0)
        dados['participantes'][0]['assistencias'] = 0
        dados['sem_autor1'] = 1
        corrigido = self.client.put(url, json=dados).json()
        self.assertEqual(corrigido['avaliacoes'], [])
        self.assertEqual(self.client.get(atleta).json()['rating'], inicial)
        self.assertEqual(self.client.delete(url).status_code, 204)
        with self.sessions() as session:
            self.assertIsNone(session.scalar(select(MatchPlayer.id)))

    def test_validacoes_e_preservacao_do_historico(self):
        dados, _ = self.jogo()
        for mudanca in (dict(gols=-1), dict(gols=1), dict(assistencias=1), dict(nota=11),
                        dict(atleta_id=999), dict(time_id=dados['time2_id'])):
            invalido = deepcopy(dados)
            invalido['participantes'][0].update(mudanca)
            self.assertEqual(self.client.post('/partidas', json=invalido).status_code, 422)
        self.assertEqual(self.client.get('/partidas').json(), [])
        resposta = self.client.post('/partidas', json=dict(dados, vale_pontos=False))
        url = f"/partidas/{resposta.json()['id']}"
        self.assertEqual(self.client.put(url, json=dict(dados,vale_pontos=True)).status_code, 422)
        dados['participantes'][0].pop('nota')
        alterado = self.client.put(url, json=dados).json()
        self.assertFalse(alterado['vale_pontos'])
        self.assertEqual(alterado['avaliacoes'][0]['nota'], 9)
        dados['participantes'][0]['nota'] = None
        self.assertEqual(self.client.put(url, json=dados).json()['avaliacoes'], [])

    def test_falha_na_correcao_desfaz_placar_e_estatisticas(self):
        dados, _ = self.jogo()
        original = self.client.post('/partidas', json=dados).json()
        url = f"/partidas/{original['id']}"
        dados.update(gols1=3,sem_autor1=1)
        with patch.object(futebol,'recalcular_rating',side_effect=OperationalError(None,None,Exception())):
            self.assertEqual(self.client.put(url, json=dados).status_code, 503)
        self.assertEqual(self.client.get(url).json(), original)

    def test_grupos_e_permissoes(self):
        dados, _ = self.jogo()
        grupo = self.client.post('/grupos', json=dict(nome='Outro')).json()
        with self.sessions.begin() as session:
            session.scalar(select(GroupAccess).where(GroupAccess.group_id == 1)).permission = 'organizador'
        jogo = self.client.post('/partidas', json=dados).json()
        url = f"/partidas/{jogo['id']}"
        self.assertEqual(self.client.put(url+'?grupo_id='+str(grupo['id']), json=dados).status_code, 404)
        self.assertEqual(self.client.put(url, json=dados).status_code, 200)
        self.assertEqual(self.client.delete(url).status_code, 403)
        with self.sessions.begin() as session:
            session.scalar(select(GroupAccess).where(GroupAccess.group_id == 1)).permission = 'consulta'
        self.assertEqual(self.client.put(url, json=dados).status_code, 403)
        self.assertEqual(self.client.post('/partidas', json=dados).status_code, 403)
        self.assertEqual(self.client.get(url).status_code, 200)
