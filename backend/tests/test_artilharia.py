import unittest

from sqlalchemy import select

import test_api
from models import GroupAccess


class ArtilhariaTests(unittest.TestCase):
    criar_atleta = test_api.ApiTests.criar_atleta

    def setUp(self):
        test_api.ApiTests.setUp(self)
        self.ids = [self.criar_atleta(nome, posicao) for nome, posicao in
                    [('Ana', 1), ('Bia', 6), ('Caio', 1), ('Davi', 6), ('Eva', 6)]]
        times = self.client.post('/times/confirmacao', json=dict(confirmado=True, times=[
            dict(nome='Azul', atleta_ids=self.ids[:2]), dict(nome='Verde', atleta_ids=self.ids[2:4])
        ])).json()
        self.a, self.b = [t['id'] for t in times]

    def dados(self, gols, extras=0):
        participantes = [dict(atleta_id=self.ids[i], time_id=self.a if i < 2 else self.b, gols=g)
                         for i, g in enumerate(gols) if g is not None]
        return dict(time1_id=self.a, time2_id=self.b, data='2026-12-21', participantes=participantes,
                    gols1=sum(g or 0 for g in gols[:2]) + extras, sem_autor1=extras,
                    gols2=sum(g or 0 for g in gols[2:]))

    def registrar(self, gols, extras=0, vale=True):
        resposta = self.client.post('/partidas', json=dict(self.dados(gols, extras), vale_pontos=vale))
        self.assertEqual(resposta.status_code, 201, resposta.text)
        return resposta.json()['id']

    def tabela(self):
        resposta = self.client.get('/artilharia')
        self.assertEqual(resposta.status_code, 200, resposta.text)
        return [(a['nome'], a['colocacao'], a['gols'], a['jogos'], a['vitorias']) for a in resposta.json()]

    def test_gols_prioritarios_vitorias_desempatam_e_jogos_apenas_informam(self):
        self.registrar([2, 1, 2, 1], extras=1)
        self.registrar([0, None, 0, 0])
        self.registrar([0, 0, 1, None])
        self.registrar([0, None, 0, 0], extras=1)
        self.registrar([0, 0, 0, 20], vale=False)
        self.assertEqual(self.tabela(), [
            ('CAIO', 1, 3, 4, 1), ('ANA', 2, 2, 4, 2),
            ('BIA', 3, 1, 2, 1), ('DAVI', 4, 1, 3, 0), ('EVA', None, 0, 0, 0)])

    def test_empate_total_mesma_colocacao_mesmo_com_jogos_diferentes(self):
        self.registrar([1, 1, 0, 0])
        self.registrar([0, None, 0, None])
        self.assertEqual(self.tabela(), [
            ('ANA', 1, 1, 2, 1), ('BIA', 1, 1, 1, 1),
            ('CAIO', 3, 0, 2, 0), ('DAVI', 3, 0, 1, 0), ('EVA', None, 0, 0, 0)])

    def test_historico_correcao_e_exclusao(self):
        inicio = self.tabela()
        self.registrar([8, 0, 0, 0], vale=False)
        self.assertEqual(self.tabela(), inicio)
        jogo = self.registrar([0, 1, 0, 0])
        self.assertEqual(self.tabela()[0], ('BIA', 1, 1, 1, 1))
        url = f'/partidas/{jogo}'
        self.assertEqual(self.client.put(url, json=self.dados([0, None, 2, 0])).status_code, 200)
        self.assertEqual(self.tabela()[0], ('CAIO', 1, 2, 1, 1))
        self.assertIn(('BIA', None, 0, 0, 0), self.tabela())
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.tabela(), inicio)

    def test_acesso_e_isolamento_do_mesmo_atleta_em_dois_grupos(self):
        self.registrar([2, 1, 0, 0])
        self.client.post('/grupos', json={'nome':'Outro'})
        perfil = self.client.post(f'/atletas/{self.ids[0]}/vinculos',
                                  json=dict(grupo_destino_id=2, rating_inicial=7)).json()
        self.assertEqual(self.client.get('/artilharia?grupo_id=2').json(), [
            dict(atleta_id=perfil['id'], nome='ANA', colocacao=None, jogos=0, gols=0, vitorias=0)])
        with self.sessions.begin() as session:
            session.scalar(select(GroupAccess).where(GroupAccess.group_id == 1)).permission = 'consulta'
            session.delete(session.scalar(select(GroupAccess).where(GroupAccess.group_id == 2)))
        self.assertEqual(self.tabela()[0], ('ANA', 1, 2, 1, 1))
        self.assertEqual(self.client.get('/artilharia?grupo_id=2').status_code, 404)
        self.client.cookies.clear()
        self.assertEqual(self.client.get('/artilharia').status_code, 401)
