CREATE TABLE IF NOT EXISTS edustream.transmitters (
 id BIGSERIAL PRIMARY KEY,
 teacher_id BIGINT REFERENCES edustream.users(id) ON DELETE CASCADE,
 token_hash TEXT UNIQUE NOT NULL,
 pairing_code TEXT UNIQUE,
 pairing_expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '10 minutes',
 name TEXT NOT NULL,
 last_seen TIMESTAMPTZ,
 report JSONB NOT NULL DEFAULT '{}',
 command JSONB,
 command_expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS transmitters_teacher_idx ON edustream.transmitters(teacher_id);
