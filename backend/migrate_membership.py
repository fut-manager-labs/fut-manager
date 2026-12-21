"""Adiciona a categoria por perfil de atleta sem alterar cadastros existentes."""
from sqlalchemy import inspect, text

from db import engine


def migrate(bind):
    with bind.begin() as connection:
        columns = {c['name'] for c in inspect(connection).get_columns('users')}
        if 'group_id' not in columns:
            raise RuntimeError('Aplique a migração de grupos primeiro.')
        if 'membership_type' not in columns:
            connection.execute(text(
                "ALTER TABLE users ADD COLUMN membership_type VARCHAR(12) NOT NULL DEFAULT 'avulso'"
            ))


if __name__ == '__main__':
    migrate(engine)
    print('Categorias de atletas configuradas.')
