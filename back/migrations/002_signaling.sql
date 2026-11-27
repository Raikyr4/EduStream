-- Signaling between the professor's transmitter and the streaming server:
-- ready -> starting (ingest open, waiting for media) -> live -> ended | failed
ALTER TABLE edustream.lessons DROP CONSTRAINT IF EXISTS lessons_status_check;
ALTER TABLE edustream.lessons ADD CONSTRAINT lessons_status_check
 CHECK(status IN ('ready','starting','live','ended','failed'));
CREATE INDEX IF NOT EXISTS lessons_teacher_idx ON edustream.lessons(teacher_id);
