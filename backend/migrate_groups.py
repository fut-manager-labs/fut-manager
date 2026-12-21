"""Migração aditiva de grupos para o MySQL. Execute com a aplicação sem gravações."""
from sqlalchemy import inspect, text

from db import engine


def migrate(connection):
    def sql(statement):
        return connection.execute(text(statement))

    def columns(table):
        return {c['name']: c for c in inspect(connection).get_columns(table)}

    sql("""CREATE TABLE IF NOT EXISTS football_groups (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4""")
    if not sql('SELECT id FROM football_groups WHERE id = 1').first():
        sql("INSERT INTO football_groups (id, name) VALUES (1, 'Futebol da semana')")
    connection.commit()
    for table in ('users', 'teams', 'match_history'):
        if 'group_id' not in columns(table):
            sql(f"""ALTER TABLE {table}
                ADD COLUMN group_id INT NOT NULL DEFAULT 1,
                ADD CONSTRAINT fk_{table}_group FOREIGN KEY (group_id)
                REFERENCES football_groups(id)""")
    # Uma mesma pessoa pode ter um perfil esportivo independente em cada grupo.
    if 'person_key' not in columns('users'):
        sql('ALTER TABLE users ADD COLUMN person_key VARCHAR(36) NULL')
    if columns('users')['person_key']['nullable']:
        sql('UPDATE users SET person_key = UUID() WHERE person_key IS NULL')
        connection.commit()
        sql('ALTER TABLE users MODIFY person_key VARCHAR(36) NOT NULL')
    if 'uq_group_person' not in {i['name'] for i in inspect(connection).get_indexes('users')}:
        sql('ALTER TABLE users ADD CONSTRAINT uq_group_person UNIQUE (group_id, person_key)')
    # Somente as partidas que já existem recebem 0. Reexecutar não redefine as novas.
    if 'counts_for_standings' not in columns('match_history'):
        sql('ALTER TABLE match_history ADD COLUMN counts_for_standings INT NOT NULL DEFAULT 0')
    sql('ALTER TABLE match_history ALTER COLUMN counts_for_standings SET DEFAULT 1')
    connection.commit()


if __name__ == '__main__':
    with engine.connect() as connection:
        migrate(connection)
    print('Grupos configurados. Confira a estrutura com check_db.py.')
