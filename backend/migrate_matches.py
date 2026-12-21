"""Registra os participantes dos placares antigos sem atribuir gols individuais."""
from sqlalchemy import text

from db import engine
from models import MatchPlayer


def migrate(bind):
    MatchPlayer.__table__.create(bind, checkfirst=True)
    with bind.begin() as connection:
        # Apenas jogos sem escalação. Reexecutar nunca reinclui quem ficou fora.
        connection.execute(text("""
            INSERT INTO match_players (match_id, team_id, user_id)
            SELECT DISTINCT mt.match_id, mt.team_id, tp.user_id
            FROM match_teams mt
            JOIN match_history m ON m.id = mt.match_id
            JOIN teams t ON t.id = mt.team_id AND t.group_id = m.group_id
            JOIN team_players tp ON tp.team_id = mt.team_id
            JOIN users u ON u.id = tp.user_id AND u.group_id = m.group_id
            LEFT JOIN match_players p ON p.match_id = mt.match_id
            WHERE p.id IS NULL
        """))


if __name__ == '__main__':
    migrate(engine)
    print('Participantes das partidas configurados.')
