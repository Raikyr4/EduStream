"""Remove only supplied users whose email is in the reserved test domain."""
import os
from pathlib import Path
import subprocess
import sys
root = Path(__file__).resolve().parents[1]
settings = dict(line.split('=', 1) for line in (root/'back/.env').read_text().splitlines() if '=' in line and not line.startswith('#'))
settings.update(os.environ)
ids = ','.join(str(int(v)) for v in sys.argv[1:])
if not ids:
    sys.exit(0)
owned = f"SELECT id FROM edustream.users WHERE id IN ({ids}) AND email LIKE '%@test.invalid'"
sql = f'DELETE FROM edustream.lessons WHERE teacher_id IN ({owned}); DELETE FROM edustream.users WHERE id IN ({owned});'
psql = Path(settings.get('POSTGRES_HOME', 'C:/Program Files/PostgreSQL/17'))/'bin/psql.exe'
subprocess.run([str(psql), '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], env=settings, check=True, capture_output=True)
