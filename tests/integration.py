"""Real HTTP/PostgreSQL/GStreamer tests of the diagram flow. Starts no camera or microphone.

  Professor -> Transmissor -> Pipeline GStreamer --SRT--> Servidor de Sinalizacao/Streaming
  --HLS--> Cliente EduStream (aluno)

Run with the server available at http://localhost:8080 (scripts/start.ps1).
The transmitter executable (transmissor/build) is started by the tests on port 18090.
Only test-owned records are removed in tearDownClass.
"""
import http.cookiejar
import json
import os
from pathlib import Path
import subprocess
import time
import unittest
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
BASE = os.environ.get('EDUSTREAM_URL', 'http://127.0.0.1:8080')
PASSWORD = 'TesteEduStream!42'
TRANSMITTER_PORT = 18090
TRANSMITTER_EXE = ROOT/'transmissor/build/edustream-transmissor.exe'


def settings():
    values = dict(line.split('=', 1) for line in (ROOT/'back/.env').read_text().splitlines() if '=' in line and not line.startswith('#'))
    values.update(os.environ)
    return values


def gst_launch():
    configured = settings().get('GSTREAMER_BIN', '')
    for folder in [configured, 'C:/Program Files/gstreamer/1.0/msvc_x86_64/bin', 'C:/Program Files/gstreamer/1.0/mingw_x86_64/bin', str(ROOT/'.tools/gstreamer/bin')]:
        if folder and (Path(folder)/'gst-launch-1.0.exe').exists():
            return str(Path(folder)/'gst-launch-1.0.exe')
    raise RuntimeError('GStreamer nao encontrado')


def transmitter_pipeline(ingest, host='127.0.0.1'):
    """Same pipeline as back/src/pipelines.hpp capturePipeline('test')."""
    uri = f"srt://{host}:{ingest['port']}?mode=caller&passphrase={ingest['passphrase']}&pbkeylen=16&latency={ingest['latency']}"
    args = [gst_launch(), '-e', 'videotestsrc', 'is-live=true', 'pattern=ball', '!', 'queue', '!', 'videoconvert', '!', 'videoscale', '!', 'videorate', '!',
            'video/x-raw,format=I420,width=1280,height=720,framerate=30/1,pixel-aspect-ratio=1/1', '!', 'x264enc', 'tune=zerolatency', 'speed-preset=ultrafast',
            'bitrate=1800', 'key-int-max=60', '!', 'h264parse', 'config-interval=-1', '!', 'queue', '!', 'mux.',
            'audiotestsrc', 'is-live=true', 'wave=sine', 'volume=0.05', '!', 'queue', '!', 'audioconvert', '!', 'audioresample', '!', 'audio/x-raw,rate=48000,channels=2', '!',
            'avenc_aac', 'bitrate=128000', '!', 'aacparse', '!', 'queue', '!', 'mux.', 'mpegtsmux', 'name=mux', 'alignment=7', '!', 'srtsink', f'uri="{uri}"']
    return subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)


class Client:
    def __init__(self, base=BASE):
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, method, path, data=None, headers=None):
        request = urllib.request.Request(self.base + path, data=json.dumps(data).encode() if data is not None else None, method=method, headers={'Content-Type': 'application/json', **(headers or {})})
        try:
            response = self.opener.open(request, timeout=35)
        except urllib.error.HTTPError as e:
            response = e
        raw = response.read()
        response.close()
        return response.status, json.loads(raw) if 'application/json' in response.headers.get('Content-Type', '') else raw


def wait_status(client, lesson_id, expected, timeout=35):
    deadline = time.time() + timeout
    lesson = None
    while time.time() < deadline:
        lesson = client.call('GET', f'/api/lessons/{lesson_id}')[1]
        if lesson['status'] == expected:
            return lesson
        time.sleep(0.5)
    raise AssertionError(f'Aula {lesson_id} nao chegou a {expected}: {lesson}')


class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suffix = str(time.time_ns())
        cls.teacher, cls.student, cls.other = Client(), Client(), Client()
        cls.users, cls.emails, cls.processes = [], {}, []
        for client, role, name in [(cls.teacher, 'teacher', 'Professor Teste'), (cls.student, 'student', 'Aluno Teste'), (cls.other, 'teacher', 'Outro Professor')]:
            email = role+name.replace(' ', '')+cls.suffix+'@test.invalid'
            status, user = client.call('POST', '/api/auth/register', {'name': name, 'email': email, 'password': PASSWORD, 'role': role})
            if status != 201:
                raise RuntimeError(user)
            cls.users.append(user['id'])
            cls.emails[name] = email
        status, cls.lesson = cls.teacher.call('POST', '/api/lessons', {'title': 'Aula de integracao '+cls.suffix, 'subject': 'Validacao', 'description': 'Teste automatizado com fonte sintetica.'})
        if status != 201:
            raise RuntimeError(cls.lesson)

    @classmethod
    def tearDownClass(cls):
        for process in cls.processes:
            process.kill()
        values = settings()
        users = ','.join(str(int(v)) for v in cls.users)
        status, lessons = cls.teacher.call('GET', '/api/lessons')
        for lesson in lessons if status == 200 else []:
            if lesson['teacher_id'] in cls.users and lesson['status'] in ('starting', 'live', 'failed'):
                cls.teacher.call('POST', f"/api/lessons/{lesson['id']}/stop", {})
        sql = f'DELETE FROM edustream.lessons WHERE teacher_id IN ({users}); DELETE FROM edustream.users WHERE id IN ({users});'
        psql = Path(values.get('POSTGRES_HOME', 'C:/Program Files/PostgreSQL/17'))/'bin/psql.exe'
        subprocess.run([str(psql), '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], env=values, check=True, capture_output=True)

    def test_01_authentication_and_validation(self):
        self.assertEqual(Client().call('GET', '/api/lessons')[0], 401)
        self.assertEqual(self.teacher.call('GET', '/api/auth/me')[1]['role'], 'teacher')
        self.assertEqual(self.teacher.call('POST', '/api/lessons', {'title': 'x', 'subject': 'AB'})[0], 400)
        self.assertEqual(self.teacher.call('POST', '/api/lessons', {'title': "SQL '; --", 'subject': 'Test'})[0], 201)
        self.assertEqual(self.teacher.call('POST', '/api/lessons', {}, {'Origin': 'http://untrusted.example'})[0], 403)
        self.assertEqual(Client().call('GET', '/transmissor.html')[0], 404, 'pagina do transmissor nao e servida pelo servidor')

    def test_02_role_and_ownership(self):
        self.assertEqual(self.student.call('POST', '/api/lessons', {'title': 'Denied', 'subject': 'Test'})[0], 403)
        self.assertEqual(self.other.call('POST', f"/api/lessons/{self.lesson['id']}/start", {'source': 'test'})[0], 403)
        self.assertEqual(self.student.call('POST', f"/api/lessons/{self.lesson['id']}/stop", {})[0], 403)
        self.assertEqual(self.teacher.call('POST', f"/api/lessons/{self.lesson['id']}/start", {'source': 'screen'})[0], 400)
        self.assertEqual(self.teacher.call('POST', f"/api/lessons/{self.lesson['id']}/stop", {})[0], 409)

    def test_03_signaling_srt_ingest_and_hls(self):
        id = self.lesson['id']
        status, started = self.teacher.call('POST', f'/api/lessons/{id}/start', {'source': 'test'})
        self.assertEqual(status, 200, started)
        self.assertEqual(started['lesson']['status'], 'starting')
        ingest = started['ingest']
        self.assertEqual(ingest['protocol'], 'srt')
        self.assertGreaterEqual(len(ingest['passphrase']), 10)
        public = self.student.call('GET', f'/api/lessons/{id}')[1]
        self.assertNotIn(ingest['passphrase'], json.dumps(public), 'senha de ingestao nao pode vazar')
        prefix = f"/media/{id}/{started['lesson']['stream_key']}/"
        self.assertEqual(self.student.call('GET', prefix+'index.m3u8')[0], 404, 'sem midia antes do transmissor')
        self.processes.append(transmitter_pipeline(ingest))
        live = wait_status(self.student, id, 'live')
        type(self).live = live
        status, manifest = self.student.call('GET', prefix+'index.m3u8')
        self.assertEqual(status, 200)
        self.assertIn(b'#EXTM3U', manifest)
        segment = next(line for line in manifest.decode().splitlines() if line.endswith('.ts'))
        status, video = self.student.call('GET', prefix+segment)
        self.assertEqual(status, 200)
        self.assertGreater(len(video), 1000)
        self.assertEqual(video[0], 0x47, 'MPEG-TS sync byte')
        self.assertEqual(Client().call('GET', prefix+'index.m3u8')[0], 401)
        self.assertEqual(self.student.call('GET', f'/media/{id}/'+('0'*64)+'/index.m3u8')[0], 404)
        self.assertEqual(self.teacher.call('POST', f'/api/lessons/{id}/start', {'source': 'test'})[0], 409)

    def test_04_presence_and_chat(self):
        id = self.lesson['id']
        self.assertEqual(self.student.call('POST', f'/api/lessons/{id}/heartbeat', {})[0], 200)
        self.assertEqual(self.student.call('GET', f'/api/lessons/{id}')[1]['viewers'], '1')
        message = "Entendi! <script>alert('x')</script>"
        self.assertEqual(self.student.call('POST', f'/api/lessons/{id}/messages', {'body': message})[0], 201)
        self.assertEqual(self.teacher.call('GET', f'/api/lessons/{id}/messages')[1][-1]['body'], message)

    def test_05_stop_and_logout(self):
        id = self.lesson['id']
        self.assertEqual(self.teacher.call('POST', f'/api/lessons/{id}/stop', {})[1]['status'], 'ended')
        self.assertEqual(self.student.call('GET', f"/media/{id}/{self.live['stream_key']}/index.m3u8")[0], 404)
        self.assertEqual(self.teacher.call('POST', f'/api/lessons/{id}/start', {'source': 'test'})[0], 409)
        self.assertEqual(self.student.call('POST', f'/api/lessons/{id}/messages', {'body': 'Depois'})[0], 409)
        logout = Client()
        logout.call('POST', '/api/auth/login', {'email': self.emails['Aluno Teste'], 'password': PASSWORD})
        self.assertEqual(logout.call('POST', '/api/auth/logout', {})[0], 200)
        self.assertEqual(logout.call('GET', '/api/auth/me')[0], 401)

    def test_06_transmitter_disconnect_is_detected(self):
        status, lesson = self.teacher.call('POST', '/api/lessons', {'title': 'Queda do transmissor', 'subject': 'Validacao'})
        id = lesson['id']
        ingest = self.teacher.call('POST', f'/api/lessons/{id}/start', {'source': 'test'})[1]['ingest']
        pipeline = transmitter_pipeline(ingest)
        self.processes.append(pipeline)
        wait_status(self.student, id, 'live')
        pipeline.kill()
        failed = wait_status(self.student, id, 'failed', timeout=30)
        self.assertIn('transmissor', failed['error'].lower())
        status, retry = self.teacher.call('POST', f'/api/lessons/{id}/start', {'source': 'test'})
        self.assertEqual(status, 200, retry)
        self.assertEqual(retry['lesson']['status'], 'starting')
        self.assertEqual(self.teacher.call('POST', f'/api/lessons/{id}/stop', {})[1]['status'], 'ended')

    @unittest.skipUnless(TRANSMITTER_EXE.exists(), 'transmissor nao compilado')
    def test_07_transmitter_application_controls_the_lesson(self):
        status, lesson = self.teacher.call('POST', '/api/lessons', {'title': 'Aula pelo Transmissor', 'subject': 'Validacao'})
        id = lesson['id']
        env = {**os.environ, 'TRANSMITTER_PORT': str(TRANSMITTER_PORT), 'TRANSMITTER_OPEN_BROWSER': 'false',
               'TRANSMITTER_RUNTIME': str(ROOT/'tests/artifacts'/f'transmitter-api-{self.suffix}'),
               'EDUSTREAM_SERVER': BASE}
        app = subprocess.Popen([str(TRANSMITTER_EXE)], cwd=ROOT/'transmissor', env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
        self.processes.append(app)
        local = Client(f'http://127.0.0.1:{TRANSMITTER_PORT}')
        for _ in range(40):
            try:
                if local.call('GET', '/local/state')[0] == 200:
                    break
            except OSError:
                time.sleep(0.25)
        self.assertEqual(local.call('POST', '/local/start', {'lesson_id': id, 'source': 'test'})[0], 401)
        self.assertEqual(local.call('POST', '/local/login', {'server': BASE, 'email': self.emails['Aluno Teste'], 'password': PASSWORD})[0], 403)
        status, user = local.call('POST', '/local/login', {'server': BASE, 'email': self.emails['Professor Teste'], 'password': PASSWORD})
        self.assertEqual(status, 200, user)
        self.assertIn(id, [l['id'] for l in local.call('GET', '/local/lessons')[1]])
        self.assertEqual(local.call('POST', '/local/logout', {}, {'Origin': 'http://evil.example'})[0], 403)
        status, state = local.call('POST', '/local/start', {'lesson_id': id, 'source': 'test'})
        self.assertEqual(status, 200, state)
        self.assertEqual(state['phase'], 'connecting')
        live = wait_status(self.student, id, 'live')
        deadline = time.time() + 15
        while local.call('GET', '/local/state')[1]['phase'] != 'live' and time.time() < deadline:
            time.sleep(0.5)
        self.assertEqual(local.call('GET', '/local/state')[1]['phase'], 'live')
        status, manifest = self.student.call('GET', f"/media/{id}/{live['stream_key']}/index.m3u8")
        self.assertEqual(status, 200)
        self.assertIn(b'#EXTM3U', manifest)
        status, stopped = local.call('POST', '/local/stop', {})
        self.assertEqual(status, 200, stopped)
        self.assertEqual(stopped['lesson']['status'], 'ended')
        self.assertEqual(local.call('GET', '/local/state')[1]['phase'], 'idle')


if __name__ == '__main__':
    unittest.main(verbosity=2)
