"""Instalação do Compose. Inicializa apenas bancos vazios ou atualiza a etapa 8."""
from sqlalchemy import inspect

import check_db
import migrate_accounts
import migrate_email
from db import Base, engine
from models import FootballGroup, Position, Role


def preparar():
    existentes = set(inspect(engine).get_table_names())
    if not existentes:
        Base.metadata.create_all(engine)
        with engine.begin() as conn:
            conn.execute(FootballGroup.__table__.insert(), {"id": 1, "name": "Futebol da semana"})
            posicoes = ["Goleiro", "Zagueiro", "Atacante", "Lateral", "Meio-campo", "Linha"]
            funcoes = ["Administrador", "Organizador", "Jogador"]
            conn.execute(Position.__table__.insert(), [
                {"id": i, "position_title": nome} for i, nome in enumerate(posicoes, 1)
            ])
            conn.execute(Role.__table__.insert(), [
                {"id": i, "role_name": nome} for i, nome in enumerate(funcoes, 1)
            ])
    elif set(Base.metadata.tables) - existentes - {'email_challenges'}:
        raise SystemExit('Banco incompleto. Confira as migrações anteriores à etapa 9.')
    else:
        migrate_email.migrate(engine)
    if check_db.main():
        raise SystemExit('Corrija a estrutura antes de iniciar a API.')
    with engine.connect() as conn:
        if not conn.scalar(FootballGroup.__table__.select().limit(1)):
            raise SystemExit('Banco sem grupo inicial. Verifique a instalação antes de continuar.')
    migrate_accounts.migrate(engine)


if __name__ == '__main__':
    preparar()
