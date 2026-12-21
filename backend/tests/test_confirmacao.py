"""O sorteio só grava após confirmação explícita e preserva a composição."""
from copy import deepcopy
import unittest
from unittest.mock import patch

from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

import test_api
from models import Team, TeamPlayer


class ConfirmacaoTests(unittest.TestCase):
    setUp = test_api.ApiTests.setUp
    criar_atleta = test_api.ApiTests.criar_atleta

    def previa(self):
        ids = [self.criar_atleta(str(i), 1 if i < 2 else 6) for i in range(4)]
        response = self.client.post('/times/sorteio', json=dict(atleta_ids=ids, nomes=['Verde', 'Azul']))
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def payload(self, previa):
        return dict(confirmado=True, times=[dict(nome=t['nome'], atleta_ids=[a['id'] for a in t['atletas']])
                                           for t in previa['times']])

    def test_previas_repetidas_nao_gravam(self):
        self.previa()
        self.previa()
        with self.sessions() as session:
            self.assertEqual(session.scalar(select(func.count()).select_from(Team)), 0)
            self.assertEqual(session.scalar(select(func.count()).select_from(TeamPlayer)), 0)

    def test_posicoes_e_goleiros_primeiro_na_previa_confirmacao_e_consulta(self):
        ids = [self.criar_atleta(str(i), 6 if i < 2 else 1) for i in range(4)]
        previa = self.client.post('/times/sorteio', json=dict(atleta_ids=ids, nomes=['A', 'B'])).json()
        salvo = self.client.post('/times/confirmacao', json=self.payload(previa))
        self.assertEqual(salvo.status_code, 201, salvo.text)
        for times in (previa['times'], salvo.json(), self.client.get('/times').json()):
            for time in times:
                self.assertEqual(time['atletas'][0]['posicao'], 'Goleiro')
                self.assertEqual(time['atletas'][0]['posicao_id'], 1)
                self.assertEqual(time['atletas'][1]['posicao'], 'Linha')
                self.assertEqual(time['atletas'][1]['posicao_id'], 6)
        for time in salvo.json():
            self.assertEqual(self.client.get(f"/times/{time['id']}").json()['atletas'], time['atletas'])

    def test_confirmacao_preserva_grupos_sem_sortear_novamente(self):
        previa = self.previa()
        with patch('futebol.equilibrar_times', side_effect=AssertionError('Não deve sortear')):
            response = self.client.post('/times/confirmacao', json=self.payload(previa))
        self.assertEqual(response.status_code, 201, response.text)
        for original, salvo in zip(previa['times'], response.json()):
            self.assertEqual(salvo['nome'], original['nome'])
            self.assertEqual(salvo['atletas'], original['atletas'])
        self.assertEqual(len(self.client.get('/times').json()), 2)

    def test_exige_confirmacao_e_rejeita_composicao_invalida(self):
        payload = self.payload(self.previa())
        casos = []
        sem_confirmacao = deepcopy(payload)
        del sem_confirmacao['confirmado']
        casos.append(sem_confirmacao)
        casos.append(payload | {'confirmado': False})
        duplicado = deepcopy(payload)
        duplicado['times'][1]['atleta_ids'][0] = duplicado['times'][0]['atleta_ids'][0]
        casos.append(duplicado)
        vazio = deepcopy(payload)
        vazio['times'][0]['atleta_ids'] = []
        casos.append(vazio)
        sem_goleiros = deepcopy(payload)
        sem_goleiros['times'][0]['atleta_ids'] = [3, 4]
        sem_goleiros['times'][1]['atleta_ids'] = [1, 2]
        casos.append(sem_goleiros)
        for caso in casos:
            with self.subTest(caso=caso):
                self.assertEqual(self.client.post('/times/confirmacao', json=caso).status_code, 422)
        self.assertEqual(self.client.get('/times').json(), [])

    def test_falha_segundo_time_desfaz_confirmacao(self):
        payload = self.payload(self.previa())
        original = Session.flush
        chamadas = 0

        def flush(session, *args, **kwargs):
            nonlocal chamadas
            if any(isinstance(obj, Team) for obj in session.new):
                chamadas += 1
                if chamadas == 2:
                    raise OperationalError(None, None, Exception('falha'))
            return original(session, *args, **kwargs)

        with patch.object(Session, 'flush', flush):
            self.assertEqual(self.client.post('/times/confirmacao', json=payload).status_code, 503)
        self.assertEqual(self.client.get('/times').json(), [])
