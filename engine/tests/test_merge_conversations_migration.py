"""Merging duplicate conversations keeps every message."""

import importlib.util
import os
from pathlib import Path
from uuid import uuid4

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations


def test_duplicate_conversations_are_merged_without_losing_messages():
    dsn = os.getenv("SOCIAL_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("requires isolated SOCIAL_TEST_DATABASE_URL")
    engine = sa.create_engine(dsn.replace("postgres://", "postgresql+psycopg2://", 1))
    schema = "merge_test_" + uuid4().hex
    path = Path(__file__).parents[1] / "migrations/versions/0033_merge_conversations.py"
    spec = importlib.util.spec_from_file_location("merge_conversations_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    try:
        with engine.begin() as connection:
            run = connection.exec_driver_sql
            run(f"CREATE SCHEMA {schema}")
            run(f"SET LOCAL search_path TO {schema}")
            run("""CREATE TABLE conversations (id text PRIMARY KEY, channel_id text, contact_id text, status text,
                last_message_at timestamptz, last_message_preview text, created_at timestamptz DEFAULT now())""")
            run("CREATE TABLE messages (id text, conversation_id text REFERENCES conversations ON DELETE CASCADE)")
            for table in ("ai_unanswered", "ai_usage"):
                run(f"CREATE TABLE {table} (conversation_id text)")
            run("""INSERT INTO conversations VALUES
                ('old', 'ig', 'budi', 'resolved', '2026-01-01', 'lama'),
                ('open', 'ig', 'budi', 'open', '2026-01-02', 'baru'),
                ('newest', 'ig', 'budi', 'resolved', '2026-01-03', 'terbaru'),
                ('r1', 'ig', 'sari', 'resolved', '2026-01-01', 'a'),
                ('r2', 'ig', 'sari', 'resolved', '2026-01-02', 'b'),
                ('other', 'fb', 'budi', 'resolved', NULL, NULL)""")
            run("INSERT INTO messages SELECT 'm-' || id, id FROM conversations")
            run("INSERT INTO ai_unanswered VALUES ('old')")
            run("INSERT INTO ai_usage VALUES ('r1')")
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
            assert dict(run("SELECT id, last_message_preview FROM conversations").all()) == {
                "open": "terbaru", "r2": "b", "other": None,
            }
            assert dict(run("SELECT id, conversation_id FROM messages").all()) == {
                "m-old": "open", "m-open": "open", "m-newest": "open",
                "m-r1": "r2", "m-r2": "r2", "m-other": "other",
            }
            assert run("SELECT conversation_id FROM ai_unanswered").scalar_one() == "open"
            assert run("SELECT conversation_id FROM ai_usage").scalar_one() == "r2"
            run(f"DROP SCHEMA {schema} CASCADE")
    finally:
        engine.dispose()
