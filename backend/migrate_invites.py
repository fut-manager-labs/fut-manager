"""Cria somente a tabela de convites e preserva os links existentes."""
from db import engine
from models import GroupInvite


def migrate(bind):
    GroupInvite.__table__.create(bind, checkfirst=True)


if __name__ == "__main__":
    migrate(engine)
    print("Tabela de convites configurada.")
