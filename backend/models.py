"""Mapeamento das tabelas de fut_manager."""
from uuid import uuid4

from sqlalchemy import DateTime, UniqueConstraint, ForeignKey, Integer, String, TIMESTAMP, text
from sqlalchemy.dialects.mysql import DOUBLE
from sqlalchemy.orm import mapped_column, relationship

from db import Base


class FootballGroup(Base):
    __tablename__ = "football_groups"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    name = mapped_column(String(100), nullable=False, unique=True)


class Account(Base):
    __tablename__ = "accounts"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    name = mapped_column(String(100), nullable=False)
    email = mapped_column(String(254), nullable=False, unique=True)
    password_hash = mapped_column(String(255), nullable=False)


class EmailChallenge(Base):
    __tablename__ = "email_challenges"
    __table_args__ = (UniqueConstraint("email", "purpose", name="uq_email_purpose"),)
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    email = mapped_column(String(254), nullable=False)
    purpose = mapped_column(String(20), nullable=False)
    code_hash = mapped_column(String(64), nullable=False)
    expires_at = mapped_column(DateTime, nullable=False, index=True)
    attempts = mapped_column(Integer, nullable=False)


class GroupAccess(Base):
    __tablename__ = "group_access"
    __table_args__ = (UniqueConstraint("group_id", "account_id", name="uq_group_account"),)
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id = mapped_column(Integer, ForeignKey("football_groups.id", name="fk_access_group"), nullable=False)
    account_id = mapped_column(Integer, ForeignKey("accounts.id", name="fk_access_account"), nullable=False)
    permission = mapped_column(String(20), nullable=False)


class GroupInvite(Base):
    __tablename__ = "group_invites"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id = mapped_column(Integer, ForeignKey("football_groups.id", name="fk_invite_group"),
                             nullable=False, unique=True)
    token_hash = mapped_column(String(64), nullable=False, unique=True)


class LoginSession(Base):
    __tablename__ = "login_sessions"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    account_id = mapped_column(Integer, ForeignKey("accounts.id", name="fk_session_account"), nullable=False)
    token_hash = mapped_column(String(64), nullable=False, unique=True)
    expires_at = mapped_column(DateTime, nullable=False, index=True)


class FirstAccess(Base):
    __tablename__ = "first_access"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    code_hash = mapped_column(String(64), nullable=True)


class Position(Base):
    __tablename__ = "positions"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    position_title = mapped_column(String(100), nullable=False)


class Role(Base):
    __tablename__ = "roles"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    role_name = mapped_column(String(100), nullable=False)


class User(Base):
    __tablename__ = "users"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id = mapped_column(Integer, ForeignKey("football_groups.id", name="fk_users_group"),
                             nullable=False, server_default=text("1"))
    membership_type = mapped_column(String(12), nullable=False, server_default=text("'avulso'"))
    person_key = mapped_column(String(36), nullable=False, default=lambda: str(uuid4()))
    __table_args__ = (UniqueConstraint("group_id", "person_key", name="uq_group_person"),)
    username = mapped_column(String(100), nullable=False)
    role_id = mapped_column(Integer, ForeignKey("roles.id", name="fk_users_roles"), nullable=True)
    created_at = mapped_column(TIMESTAMP, nullable=True, server_default=text("CURRENT_TIMESTAMP"))
    rating = mapped_column(DOUBLE, nullable=True)
    initial_rating = mapped_column(DOUBLE, nullable=True)
    current_position_id = mapped_column(Integer, ForeignKey("positions.id", name="fk_users_current_position"), nullable=True)
    last_position_id = mapped_column(Integer, ForeignKey("positions.id", name="fk_users_last_position"), nullable=True)
    role = relationship("Role")
    current_position = relationship("Position", foreign_keys=[current_position_id])
    last_position = relationship("Position", foreign_keys=[last_position_id])


class Team(Base):
    __tablename__ = "teams"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id = mapped_column(Integer, ForeignKey("football_groups.id", name="fk_teams_group"),
                             nullable=False, server_default=text("1"))
    team_name = mapped_column(String(100), nullable=True)
    created_at = mapped_column(TIMESTAMP, nullable=True, server_default=text("CURRENT_TIMESTAMP"))


class TeamPlayer(Base):
    __tablename__ = "team_players"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    team_id = mapped_column(Integer, ForeignKey("teams.id", name="fk_team_players_team"), nullable=False)
    user_id = mapped_column(Integer, ForeignKey("users.id", name="fk_team_players_user"), nullable=False)
    team = relationship("Team")
    user = relationship("User")


class MatchHistory(Base):
    __tablename__ = "match_history"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id = mapped_column(Integer, ForeignKey("football_groups.id", name="fk_match_history_group"),
                             nullable=False, server_default=text("1"))
    counts_for_standings = mapped_column(Integer, nullable=False, server_default=text("1"))
    match_date = mapped_column(TIMESTAMP, nullable=True)


class MatchTeam(Base):
    __tablename__ = "match_teams"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    match_id = mapped_column(Integer, ForeignKey("match_history.id", name="fk_match_teams_match"), nullable=False)
    team_id = mapped_column(Integer, ForeignKey("teams.id", name="fk_match_teams_team"), nullable=False)
    goals = mapped_column(Integer, nullable=True, server_default=text("0"))
    match = relationship("MatchHistory")
    team = relationship("Team")


class MatchPlayer(Base):
    __tablename__ = "match_players"
    __table_args__ = (UniqueConstraint("match_id", "user_id", name="uq_match_participant"),)
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    match_id = mapped_column(Integer, ForeignKey("match_history.id", name="fk_participant_match"), nullable=False)
    team_id = mapped_column(Integer, ForeignKey("teams.id", name="fk_participant_team"), nullable=False)
    user_id = mapped_column(Integer, ForeignKey("users.id", name="fk_participant_user"), nullable=False)
    goals = mapped_column(Integer, nullable=False, server_default=text("0"))
    assists = mapped_column(Integer, nullable=False, server_default=text("0"))


class PlayerMatchRating(Base):
    __tablename__ = "player_match_ratings"
    id = mapped_column(Integer, primary_key=True, autoincrement=True)
    match_id = mapped_column(Integer, ForeignKey("match_history.id", name="fk_player_match_ratings_match"), nullable=False)
    user_id = mapped_column(Integer, ForeignKey("users.id", name="fk_player_match_ratings_user"), nullable=False)
    rating = mapped_column(DOUBLE, nullable=True)
    match = relationship("MatchHistory")
    user = relationship("User")
