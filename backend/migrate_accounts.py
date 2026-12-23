"""Instala contas e prepara o acesso inicial sem alterar tabelas esportivas."""
import hashlib
import os
from pathlib import Path
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from db import Base, engine
from models import Account, GroupAccess, LoginSession, FirstAccess, FootballGroup

CODE_FILE = Path(os.getenv('FIRST_ACCESS_FILE', Path(__file__).with_name('.env.primeiro-acesso')))


def migrate(bind, code_file=CODE_FILE):
    with bind.connect() as connection:
        connection.execute(select(FootballGroup.id).limit(1))
    Base.metadata.create_all(bind, tables=[
        Account.__table__, GroupAccess.__table__, LoginSession.__table__, FirstAccess.__table__])
    with Session(bind) as session, session.begin():
        state = session.get(FirstAccess, 1, with_for_update=True)
        if state and state.code_hash is None:
            return
        if session.scalar(select(Account.id).limit(1)) is not None:
            raise RuntimeError('Já existem contas. Confira a configuração de primeiro acesso.')
        if state and code_file.exists():
            existing = code_file.read_text(encoding='ascii').strip()
            if hashlib.sha256(existing.encode()).hexdigest() == state.code_hash:
                return
        code = secrets.token_urlsafe(18)
        code_file.write_text(code + '\n', encoding='ascii')
        session.merge(FirstAccess(id=1, code_hash=hashlib.sha256(code.encode()).hexdigest()))


if __name__ == '__main__':
    migrate(engine)
    print('Contas configuradas. Se o primeiro acesso estiver pendente, consulte .env.primeiro-acesso.')
