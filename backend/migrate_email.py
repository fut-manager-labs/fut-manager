"""Adiciona os desafios temporários de e-mail sem alterar as contas existentes."""
from db import engine
from models import EmailChallenge


def migrate(bind):
    EmailChallenge.__table__.create(bind, checkfirst=True)


if __name__ == '__main__':
    migrate(engine)
    print('Tabela de confirmação de e-mail configurada.')
