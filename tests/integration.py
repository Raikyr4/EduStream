"""Real HTTP/PostgreSQL/GStreamer tests. Starts no camera or microphone.
Run with the backend available at http://localhost:8080.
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

class Client:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
    def call(self, method, path, data=None, headers=None):
        request = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, method=method, headers={'Content-Type': 'application/json', **(headers or {})})
        try:
            response = self.opener.open(request, timeout=35)
        except urllib.error.HTTPError as e:
            response = e
        raw = response.read()
        response.close()
        return response.status, json.loads(raw) if 'application/json' in response.headers.get('Content-Type', '') else raw

class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.suffix = str(time.time_ns())
        cls.teacher, cls.student, cls.other = Client(), Client(), Client()
        cls.users = []
        cls.lesson_ids = []
        for client, role, name in [(cls.teacher, 'teacher', 'Professor Teste'), (cls.student, 'student', 'Aluno Teste'), (cls.other, 'teacher', 'Outro Professor')]:
            status, user = client.call('POST', '/api/auth/register', {'name': name, 'email': role+name.replace(' ', '')+cls.suffix+'@test.invalid', 'password': 'TesteEduStream!42', 'role': role})
            if status != 201:
                raise RuntimeError(user)
            cls.users.append(user['id'])
        status, cls.lesson = cls.teacher.call('POST', '/api/lessons', {'title': 'Aula de integracao '+cls.suffix, 'subject': 'Validacao', 'description': 'Teste automatizado com fonte sintetica.'})
        if status != 201:
            raise RuntimeError(cls.lesson)
        cls.lesson_ids.append(cls.lesson['id'])

    @classmethod
    def tearDownClass(cls):
        for lesson_id in cls.lesson_ids:
            cls.teacher.call('POST', f'/api/lessons/{lesson_id}/stop', {})
        settings = dict(line.split('=', 1) for line in (ROOT/'back/.env').read_text().splitlines() if '=' in line and not line.startswith('#'))
        settings.update(os.environ)
        users = ','.join(str(int(v)) for v in cls.users)
        sql = f'DELETE FROM edustream.lessons WHERE teacher_id IN ({users}); DELETE FROM edustream.users WHERE id IN ({users});'
        psql = Path(settings.get('POSTGRES_HOME', 'C:/Program Files/PostgreSQL/17'))/'bin/psql.exe'
        subprocess.run([str(psql), '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], env=settings, check=True, capture_output=True)

    def test_01_authentication_and_validation(self):
        self.assertEqual(Client().call('GET', '/api/lessons')[0], 401)
        self.assertEqual(self.teacher.call('GET', '/api/auth/me')[1]['role'], 'teacher')
        self.assertEqual(self.teacher.call('POST', '/api/lessons', {'title': 'x', 'subject': 'AB'})[0], 400)
        self.assertEqual(self.teacher.call('POST', '/api/lessons', {'title': "SQL '; --", 'subject': 'Test'})[0], 201)
        self.assertEqual(self.teacher.call('POST', '/api/lessons', {}, {'Origin': 'http://untrusted.example'})[0], 403)

    def test_02_role_and_ownership(self):
        self.assertEqual(self.student.call('POST', '/api/lessons', {'title': 'Denied', 'subject': 'Test'})[0], 403)
        self.assertEqual(self.other.call('POST', f"/api/lessons/{self.lesson['id']}/start", {'source': 'test'})[0], 403)
        self.assertEqual(self.student.call('POST', f"/api/lessons/{self.lesson['id']}/stop", {})[0], 403)

    def test_03_real_media_pipeline(self):
        id = self.lesson['id']
        status, live = self.teacher.call('POST', f'/api/lessons/{id}/start', {'source': 'test'})
        self.assertEqual(status, 200, live)
        self.assertEqual(live['status'], 'live')
        type(self).live = live
        prefix = f"/media/{id}/{live['stream_key']}/"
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
        self.assertEqual(self.student.call('POST', '/api/auth/logout', {})[0], 200)
        self.assertEqual(self.student.call('GET', '/api/auth/me')[0], 401)

if __name__ == '__main__':
    unittest.main(verbosity=2)
