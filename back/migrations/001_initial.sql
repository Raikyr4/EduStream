CREATE SCHEMA IF NOT EXISTS edustream;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA edustream;
SET search_path TO edustream, public;
CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('teacher','student')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '12 hours'
);
CREATE TABLE IF NOT EXISTS lessons (
 id BIGSERIAL PRIMARY KEY, teacher_id BIGINT NOT NULL REFERENCES users(id),
 title TEXT NOT NULL, subject TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'ready' CHECK(status IN ('ready','live','ended','failed')),
 source TEXT CHECK(source IN ('test','camera')), stream_key TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), started_at TIMESTAMPTZ, ended_at TIMESTAMPTZ,
 error TEXT
);
CREATE TABLE IF NOT EXISTS attendance (
 lesson_id BIGINT REFERENCES lessons(id) ON DELETE CASCADE,
 user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
 last_seen TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(lesson_id,user_id)
);
CREATE TABLE IF NOT EXISTS messages (
 id BIGSERIAL PRIMARY KEY, lesson_id BIGINT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
 user_id BIGINT NOT NULL REFERENCES users(id), body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_lesson_id_idx ON messages(lesson_id,id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
