"""Medicao dos requisitos nao funcionais (RNF05-RNF09) do EduStream.

Executa uma aula real com o servidor em http://localhost:8080 (scripts/start.ps1) e mede:

  * latencia ponta a ponta (captura no transmissor -> quadro exibido no player do aluno);
  * latencia de publicacao do segmento HLS no servidor e regularidade da segmentacao;
  * taxa de bits do fluxo, alinhamento audio/video (PTS) e continuidade da reproducao;
  * CPU e memoria do transmissor, da ingestao e do servidor;
  * carga: N espectadores HLS simultaneos (com a sonda de latencia ativa);
  * tempo de partida, deteccao de queda do transmissor e encerramento.

O transmissor usa a mesma cadeia de codificacao de back/src/pipelines.hpp (H.264 + AAC,
MPEG-TS, SRT com senha); apenas a fonte de video sintetica desenha o relogio de parede
(clockoverlay) para permitir a medicao de latencia. Nao abre camera nem microfone.

Uso:  python tests/nfr/measure.py [--probe 300] [--levels 10] [--level-seconds 65]
Saida: tests/artifacts/nfr/<data-hora>/ (raw.json, resumo.md)
"""
import argparse
import json
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
import threading
import time

import psutil
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from integration import BASE, PASSWORD, ROOT, gst_launch, settings  # noqa: E402

NODE_PROBE = Path(__file__).with_name('player_latency.mjs')


# ---------------------------------------------------------------- utilitarios
def pct(values, p):
    values = sorted(values)
    if not values:
        return None
    k = (len(values) - 1) * p / 100
    lo, hi = int(k), min(int(k) + 1, len(values) - 1)
    return values[lo] + (values[hi] - values[lo]) * (k - lo)


def describe(values, unit='', digits=3):
    if not values:
        return {'n': 0}
    return {'n': len(values), 'mean': round(statistics.fmean(values), digits), 'stdev': round(statistics.pstdev(values), digits),
            'min': round(min(values), digits), 'p50': round(pct(values, 50), digits), 'p95': round(pct(values, 95), digits),
            'max': round(max(values), digits), 'unit': unit}


def ts_pts(data):
    """Primeiro PTS de video (0xE0) e de audio (0xC0) de um segmento MPEG-TS, em ticks de 90 kHz."""
    found = {}
    for i in range(0, len(data) - 187, 188):
        p = data[i:i + 188]
        if p[0] != 0x47 or not p[1] & 0x40:
            continue
        afc, off = (p[3] >> 4) & 3, 4
        if afc & 2:
            off += 1 + p[4]
        if not afc & 1 or p[off:off + 3] != b'\x00\x00\x01':
            continue
        sid, flags = p[off + 3], p[off + 7]
        kind = 'video' if 0xE0 <= sid <= 0xEF else 'audio' if 0xC0 <= sid <= 0xDF else None
        if kind and kind not in found and flags & 0x80:
            b = p[off + 9:off + 14]
            found[kind] = ((b[0] >> 1) & 7) << 30 | b[1] << 22 | (b[2] >> 1) << 15 | b[3] << 7 | b[4] >> 1
        if len(found) == 2:
            break
    return found.get('video'), found.get('audio')


class Api:
    def __init__(self):
        self.s = requests.Session()

    def call(self, method, path, data=None):
        r = self.s.request(method, BASE + path, json=data, timeout=35)
        return r.status_code, (r.json() if 'application/json' in r.headers.get('Content-Type', '') else r.content)


def session_with(cookies):
    s = requests.Session()
    s.cookies.update(cookies)
    return s


def parse_playlist(text):
    entries, duration = [], None
    for line in text.splitlines():
        if line.startswith('#EXTINF:'):
            duration = float(line[8:].split(',')[0])
        elif line and not line.startswith('#'):
            entries.append((line, duration))
    return entries


def seq(name):
    return int(re.search(r'(\d+)\.ts$', name).group(1))


# ------------------------------------------------------------ transmissor
FONT = 'font-desc="Sans Bold 120"'
FRAME_W, FRAME_H = 320, 180  # quadros decodificados para leitura do relogio (1/4 de 1280x720)
REGIONS = {'minute': (12, 26, 100, 64), 'second': (206, 92, 102, 60)}  # x, y, w, h (igual a player_latency.mjs)


def source_args(source):
    """'clock': fundo preto com minuto e segundo do relogio de parede; 'ball' (sinal de teste do
    EduStream) e 'snow' (ruido, pior caso para o codificador) servem para medir a taxa de bits."""
    if source != 'clock':
        return ['videotestsrc', 'is-live=true', f'pattern={source}']
    return ['videotestsrc', 'is-live=true', 'pattern=black', '!', 'video/x-raw,format=I420,width=1280,height=720,framerate=30/1', '!',
            'clockoverlay', 'time-format="%M"', 'valignment=top', 'halignment=left', FONT, '!',
            'clockoverlay', 'time-format="%S"', 'valignment=bottom', 'halignment=right', FONT]


def tx_pipeline(ingest, source='clock'):
    """Mesma cadeia de capturePipeline (back/src/pipelines.hpp), com a fonte de video escolhida."""
    uri = f"srt://127.0.0.1:{ingest['port']}?mode=caller&passphrase={ingest['passphrase']}&pbkeylen=16&latency={ingest['latency']}"
    return [gst_launch(), '-e', *source_args(source), '!',
            'queue', '!', 'videoconvert', '!', 'videoscale', '!', 'videorate', '!',
            'video/x-raw,format=I420,width=1280,height=720,framerate=30/1,pixel-aspect-ratio=1/1', '!', 'x264enc', 'tune=zerolatency', 'speed-preset=ultrafast',
            'bitrate=1800', 'key-int-max=60', '!', 'h264parse', 'config-interval=-1', '!', 'queue', '!', 'mux.',
            'audiotestsrc', 'is-live=true', 'wave=sine', 'volume=0.05', '!', 'queue', '!', 'audioconvert', '!', 'audioresample', '!', 'audio/x-raw,rate=48000,channels=2', '!',
            'avenc_aac', 'bitrate=128000', '!', 'aacparse', '!', 'queue', '!', 'mux.', 'mpegtsmux', 'name=mux', 'alignment=7', '!', 'srtsink', f'uri="{uri}"']


class Transmitter:
    """Processo gst-launch do transmissor; registra o instante em que a pipeline entra em PLAYING."""

    def __init__(self, args):
        env = {**os.environ, 'GST_DEBUG': 'GST_STATES:4', 'GST_DEBUG_NO_COLOR': '1'}
        self.playing_at = None
        self.started_at = time.time()
        self.proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, env=env, creationflags=subprocess.CREATE_NO_WINDOW)
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        for raw in self.proc.stderr:
            if self.playing_at is None and b'pipeline0' in raw and b'completed state change to PLAYING' in raw:
                self.playing_at = time.time()


# ---------------------------------------------------------- coleta continua
class SegmentPoller(threading.Thread):
    """Consulta a playlist a cada 25 ms, registra quando cada segmento aparece e o analisa."""

    def __init__(self, session, prefix, save_dir=None):
        super().__init__(daemon=True)
        self.s, self.prefix, self.segments, self.stop = session, prefix, {}, threading.Event()
        self.save_dir = save_dir
        if save_dir:
            save_dir.mkdir(parents=True, exist_ok=True)

    def run(self):
        while not self.stop.is_set():
            try:
                r = self.s.get(BASE + self.prefix + 'index.m3u8', timeout=5)
                now = time.time()
                if r.status_code == 200:
                    for name, duration in parse_playlist(r.text):
                        if name not in self.segments:
                            self.segments[name] = {'name': name, 'seq': seq(name), 'seen': now, 'extinf': duration}
                            data = self.s.get(BASE + self.prefix + name, timeout=5).content
                            video, audio = ts_pts(data)
                            self.segments[name].update(bytes=len(data), video_pts=video, audio_pts=audio)
                            if self.save_dir:
                                (self.save_dir / name).write_bytes(data)
            except requests.RequestException:
                pass
            time.sleep(0.025)


class Sampler(threading.Thread):
    """Amostra CPU (% de um nucleo) e memoria (RSS) dos processos a cada segundo."""

    def __init__(self, server_pid):
        super().__init__(daemon=True)
        self.server = psutil.Process(server_pid)
        self.transmitter_pid = None
        self.phase, self.samples, self.stop, self.cache = 'setup', [], threading.Event(), {}

    def proc(self, pid):
        if pid not in self.cache:
            self.cache[pid] = psutil.Process(pid)
            self.cache[pid].cpu_percent(None)
        return self.cache[pid]

    def run(self):
        psutil.cpu_percent(None)
        while not self.stop.wait(1.0):
            sample = {'t': time.time(), 'phase': self.phase, 'system_cpu': psutil.cpu_percent(None)}
            groups = {'server': [self.server.pid], 'ingest': [], 'transmitter': [self.transmitter_pid] if self.transmitter_pid else []}
            try:
                groups['ingest'] = [c.pid for c in self.server.children(recursive=True) if c.name().lower().startswith('gst-launch')]
            except psutil.Error:
                pass
            for key, pids in groups.items():
                cpu = rss = 0.0
                for pid in pids:
                    try:
                        p = self.proc(pid)
                        cpu += p.cpu_percent(None)
                        rss += p.memory_info().rss / 2**20
                    except psutil.Error:
                        pass
                sample[key] = {'cpu': cpu, 'rss_mb': rss} if pids else None
            self.samples.append(sample)


# ------------------------------------------------- leitura do relogio na imagem
GRAY = ['!', 'videoconvert', '!', 'videoscale', '!', f'video/x-raw,format=GRAY8,width={FRAME_W},height={FRAME_H}', '!', 'filesink']


def frames_of(raw):
    size = FRAME_W * FRAME_H
    return [raw[i:i + size] for i in range(0, len(raw) - size + 1, size)]


def region_bits(frame, name):
    x, y, w, h = REGIONS[name]
    return bytes(1 if frame[(y + r) * FRAME_W + x + c] > 128 else 0 for r in range(h) for c in range(w))


def make_templates(folder):
    """Desenha 00..59 com textoverlay (mesma classe-base, fonte e posicao do clockoverlay)."""
    folder.mkdir(parents=True, exist_ok=True)
    templates = {'minute': {}, 'second': {}}
    for k in range(60):
        path = folder / f'{k:02d}.gray'
        if not path.exists():
            subprocess.run([gst_launch(), '-q', 'videotestsrc', 'num-buffers=1', 'pattern=black', '!', 'video/x-raw,format=I420,width=1280,height=720', '!',
                            'textoverlay', f'text="{k:02d}"', 'valignment=top', 'halignment=left', FONT, '!',
                            'textoverlay', f'text="{k:02d}"', 'valignment=bottom', 'halignment=right', FONT, *GRAY, f'location="{path.as_posix()}"'],
                           check=True, creationflags=subprocess.CREATE_NO_WINDOW)
        frame = path.read_bytes()
        for name in templates:
            templates[name][k] = region_bits(frame, name)
    return templates


def read_digits(bits, templates):
    scores = sorted((sum(a != b for a, b in zip(bits, t)), k) for k, t in templates.items())
    return scores[0][1], scores[0][0] / len(bits), scores[1][0] / len(bits)


def segment_capture_time(path, seen, templates):
    """Instante de captura do 1o quadro do segmento, lido do relogio desenhado na imagem.
    Procura o quadro em que o segundo muda (capturado logo apos a virada do segundo)."""
    raw_path = path.with_suffix('.gray')
    subprocess.run([gst_launch(), '-q', 'filesrc', f'location="{path.as_posix()}"', '!', 'tsdemux', '!', 'h264parse', '!', 'avdec_h264', *GRAY, f'location="{raw_path.as_posix()}"'],
                   check=True, creationflags=subprocess.CREATE_NO_WINDOW)
    frames = frames_of(raw_path.read_bytes())
    raw_path.unlink()
    previous = region_bits(frames[0], 'second')
    for i in range(1, len(frames)):
        bits = region_bits(frames[i], 'second')
        if sum(a != b for a, b in zip(bits, previous)) > len(bits) * 0.05:
            second, err, runner_up = read_digits(bits, templates['second'])
            minute, merr, _ = read_digits(region_bits(frames[i], 'minute'), templates['minute'])
            local = time.localtime(seen)
            stamp = time.mktime((local.tm_year, local.tm_mon, local.tm_mday, local.tm_hour, minute, second, 0, 0, -1))
            if stamp > seen:
                stamp -= 3600
            return {'first_frame': stamp - i / 30, 'frames': len(frames), 'change_at': i, 'match_err': round(max(err, merr), 4), 'runner_up_err': round(runner_up, 4)}
        previous = bits
    return None


# ----------------------------------------------------------- sonda e carga
def run_probe(email, lesson_id, seconds, out):
    cmd = ['node', str(NODE_PROBE), BASE, email, PASSWORD, str(lesson_id), str(seconds), str(out)]
    return subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)


def probe_latency(path):
    """Converte as mudancas de minuto/segundo detectadas no player em latencias (s)."""
    data = json.loads(Path(path).read_text())
    events = data['events']
    minutes = [(e['wall'] / 1000) % 60 for e in events if e['name'] == 'minute']
    result = {'first_frame_s': (data['firstFrame'] - data['opened']) / 1000, 'frames': data['frames'],
              'waiting_events': data['waiting'], 'stalled_ms': round(data['stalledMs']), 'dropped_frames': data['droppedFrames'],
              'total_frames': data['totalFrames'], 'resolution': f"{data['width']}x{data['height']}",
              'minute_latencies': [round(m, 3) for m in minutes],
              'buffer_ahead': describe([b['ahead'] for b in data['buffer']], 's')}
    if not minutes:
        result['error'] = 'nenhuma troca de minuto observada; aumente a duracao'
        return result
    anchor = statistics.median(minutes)
    latencies = []
    for e in events:
        if e['name'] == 'second':
            frac = (e['wall'] / 1000) % 1
            latencies.append(round(anchor - frac) + frac)
    result['latency'] = describe(latencies, 's')
    return result


def viewer(base_prefix, cookies, stop_at, records):
    s = requests.Session()
    s.cookies.update(cookies)
    seen, first, rec = set(), True, {'playlist_ms': [], 'segment_ms': [], 'bytes': 0, 'errors': 0, 'seqs': []}
    records.append(rec)
    while time.time() < stop_at:
        started = time.time()
        try:
            t = time.perf_counter()
            r = s.get(BASE + base_prefix + 'index.m3u8', timeout=10)
            rec['playlist_ms'].append((time.perf_counter() - t) * 1000)
            if r.status_code != 200:
                rec['errors'] += 1
                time.sleep(1)
                continue
            names = [n for n, _ in parse_playlist(r.text)]
            if first:  # como o hls.js: comeca 3 segmentos antes da borda ao vivo
                names, first = names[-3:], False
            for name in names:
                if name in seen:
                    continue
                t = time.perf_counter()
                seg = s.get(BASE + base_prefix + name, timeout=10)
                if seg.status_code != 200:
                    rec['errors'] += 1
                    continue
                rec['segment_ms'].append((time.perf_counter() - t) * 1000)
                rec['bytes'] += len(seg.content)
                rec['seqs'].append(seq(name))
                seen.add(name)
        except requests.RequestException:
            rec['errors'] += 1
        time.sleep(max(0.0, 2.0 - (time.time() - started)))  # recarga a cada duracao-alvo


def summarize_load(records, duration):
    playlist = [x for r in records for x in r['playlist_ms']]
    segment = [x for r in records for x in r['segment_ms']]
    missed = 0
    for r in records:
        s = sorted(r['seqs'])
        missed += sum(b - a - 1 for a, b in zip(s, s[1:]) if b - a > 1)
    return {'viewers': len(records), 'errors': sum(r['errors'] for r in records), 'missed_segments': missed,
            'segments_delivered': len(segment), 'delivered_mbps': round(sum(r['bytes'] for r in records) * 8 / duration / 1e6, 2),
            'playlist_ms': describe(playlist, 'ms', 1), 'segment_ms': describe(segment, 'ms', 1)}


def resources(samples, phase):
    out = {}
    for key in ('transmitter', 'ingest', 'server'):
        rows = [s[key] for s in samples if s['phase'] == phase and s.get(key)]
        if rows:
            out[key] = {'cpu_pct_core': describe([r['cpu'] for r in rows], '%', 1), 'rss_mb': describe([r['rss_mb'] for r in rows], 'MB', 1)}
    rows = [s['system_cpu'] for s in samples if s['phase'] == phase]
    out['system_cpu_pct'] = describe(rows, '%', 1)
    return out


def wait_for(fn, timeout, step=0.1):
    deadline = time.time() + timeout
    while time.time() < deadline:
        value = fn()
        if value:
            return value
        time.sleep(step)
    raise TimeoutError


# ------------------------------------------------------------------- principal
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--probe', type=int, default=300, help='segundos de medicao de latencia sem carga')
    ap.add_argument('--levels', default='10', help='espectadores simultaneos por nivel de carga')
    ap.add_argument('--level-seconds', type=int, default=65)
    ap.add_argument('--bitrate-seconds', type=int, default=30)
    args = ap.parse_args()
    levels = [int(x) for x in args.levels.split(',') if x]

    out = ROOT / 'tests/artifacts/nfr' / time.strftime('%Y%m%d-%H%M%S')
    out.mkdir(parents=True, exist_ok=True)
    suffix = str(time.time_ns())
    teacher, student = Api(), Api()
    users, procs, raw = [], [], {'started': time.strftime('%Y-%m-%d %H:%M:%S'), 'args': vars(args)}
    raw['environment'] = {'cpu': os.environ.get('PROCESSOR_IDENTIFIER'), 'logical_cpus': psutil.cpu_count(),
                          'ram_gb': round(psutil.virtual_memory().total / 2**30, 1), 'health': requests.get(BASE + '/api/health', timeout=5).json()}
    server_pid = int((ROOT / 'back/runtime/server.pid').read_text())
    sampler = Sampler(server_pid)
    sampler.start()
    lesson_id = None
    try:
        emails = {}
        for api, role in [(teacher, 'teacher'), (student, 'student')]:
            emails[role] = f'nfr-{role}-{suffix}@test.invalid'
            status, user = api.call('POST', '/api/auth/register', {'name': f'NFR {role}', 'email': emails[role], 'password': PASSWORD, 'role': role})
            assert status == 201, user
            users.append(user['id'])
        status, lesson = teacher.call('POST', '/api/lessons', {'title': 'Medicao de RNF ' + suffix, 'subject': 'Validacao'})
        assert status == 201, lesson
        lesson_id = lesson['id']
        status_of = lambda: student.call('GET', f'/api/lessons/{lesson_id}')[1]['status']  # noqa: E731

        # 1. Partida: sinalizacao start -> live
        print('[1] partida da transmissao', flush=True)
        t_start = time.time()
        status, started = teacher.call('POST', f'/api/lessons/{lesson_id}/start', {'source': 'test'})
        assert status == 200, started
        t_signal = time.time()
        tx = Transmitter(tx_pipeline(started['ingest']))
        procs.append(tx.proc)
        sampler.transmitter_pid = tx.proc.pid
        prefix = f"/media/{lesson_id}/{started['lesson']['stream_key']}/"
        cookies = student.s.cookies.get_dict()
        poller = SegmentPoller(session_with(cookies), prefix, out / 'segments')
        poller.start()
        wait_for(lambda: status_of() == 'live', 35)
        t_live = time.time()
        first_seen = wait_for(lambda: min((s['seen'] for s in poller.segments.values()), default=None), 10)
        raw['startup'] = {'signal_s': round(t_signal - t_start, 3), 'start_to_live_s': round(t_live - t_start, 3),
                          'start_to_first_segment_s': round(first_seen - t_start, 3),
                          'transmitter_playing_after_launch_s': round((tx.playing_at or t_live) - tx.started_at, 3)}

        # 2. Regime sem carga: latencia ponta a ponta, segmentacao, bitrate, recursos
        print(f'[2] latencia sem carga ({args.probe} s)', flush=True)
        sampler.phase = 'steady'
        probe_out = out / 'probe-steady.json'
        probe = run_probe(emails['student'], lesson_id, args.probe, probe_out)
        log = probe.communicate(timeout=args.probe + 120)[0].decode(errors='replace')
        assert probe.returncode == 0, log
        raw['latency_steady'] = probe_latency(probe_out)

        # 3. Carga: N espectadores HLS + sonda de latencia em paralelo
        raw['load'] = []
        for n in levels:
            print(f'[3] carga com {n} espectadores', flush=True)
            sampler.phase = f'load-{n}'
            records = []
            stop_at = time.time() + args.level_seconds + 15
            threads = [threading.Thread(target=viewer, args=(prefix, cookies, stop_at, records), daemon=True) for _ in range(n)]
            for t in threads:
                t.start()
            probe_out = out / f'probe-load-{n}.json'
            probe = run_probe(emails['student'], lesson_id, args.level_seconds, probe_out)
            log = probe.communicate(timeout=args.level_seconds + 120)[0].decode(errors='replace')
            for t in threads:
                t.join()
            level = summarize_load(records, args.level_seconds + 15)
            level['latency'] = probe_latency(probe_out) if probe.returncode == 0 else {'error': log[-500:]}
            level['resources'] = resources(sampler.samples, f'load-{n}')
            raw['load'].append(level)
            sampler.phase = 'rest'
            time.sleep(10)

        # 4. Queda do transmissor e nova tentativa (duas vezes), medindo a taxa de bits com o
        #    sinal de teste do EduStream (bola) e com ruido (pior caso); depois o encerramento
        print('[4] queda, nova tentativa, taxa de bits e encerramento', flush=True)
        sampler.phase = 'recovery'
        poller.stop.set()
        poller.join()
        recovery = {'kill_to_failed_s': [], 'retry_to_live_s': []}
        raw['bitrate_by_source'] = {}
        current, current_prefix = tx.proc, prefix
        for source in ('ball', 'snow'):
            t_kill = time.time()
            current.kill()
            wait_for(lambda: status_of() == 'failed', 40)
            recovery['kill_to_failed_s'].append(round(time.time() - t_kill, 3))
            t_retry = time.time()
            status, retried = teacher.call('POST', f'/api/lessons/{lesson_id}/start', {'source': 'test'})
            assert status == 200, retried
            current = subprocess.Popen(tx_pipeline(retried['ingest'], source), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
            procs.append(current)
            sampler.transmitter_pid = current.pid
            wait_for(lambda: status_of() == 'live', 35)
            recovery['retry_to_live_s'].append(round(time.time() - t_retry, 3))
            current_prefix = f"/media/{lesson_id}/{retried['lesson']['stream_key']}/"
            sampler.phase = f'bitrate-{source}'
            p = SegmentPoller(session_with(cookies), current_prefix)
            p.start()
            time.sleep(args.bitrate_seconds)
            p.stop.set()
            p.join()
            rates = [s['bytes'] * 8 / s['extinf'] / 1e6 for s in p.segments.values() if s.get('bytes') and s['seq'] > 0]
            raw['bitrate_by_source'][source] = {'bitrate_mbps': describe(rates, 'Mbit/s'), 'resources': resources(sampler.samples, f'bitrate-{source}')}
            sampler.phase = 'recovery'
        t_stop = time.time()
        status, stopped = teacher.call('POST', f'/api/lessons/{lesson_id}/stop', {})
        recovery.update(stop_response_s=round(time.time() - t_stop, 3), stop_status=stopped.get('status') if isinstance(stopped, dict) else stopped,
                        media_after_stop=student.s.get(BASE + current_prefix + 'index.m3u8', timeout=5).status_code,
                        old_key_after_retry=student.s.get(BASE + prefix + 'index.m3u8', timeout=5).status_code)
        raw['recovery'] = recovery

        # 5. Analise dos segmentos do fluxo com relogio. A origem dos tempos (captura do 1o quadro
        #    que chegou ao HLS) e lida do proprio relogio desenhado na imagem, em ate 15 segmentos.
        print('[5] analise dos segmentos', flush=True)
        segs = sorted((s for s in poller.segments.values() if s.get('video_pts') is not None), key=lambda s: s['seq'])
        v0 = segs[0]['video_pts']
        templates = make_templates(out / 'templates')
        calib = []
        for s in segs[::max(1, len(segs) // 15)][:15]:
            r = segment_capture_time(out / 'segments' / s['name'], s['seen'], templates)
            if r:
                r.update(seq=s['seq'], t0=r['first_frame'] - (s['video_pts'] - v0) / 90000)
                calib.append(r)
        t0 = statistics.median(c['t0'] for c in calib) if calib else tx.playing_at
        raw['clock_calibration'] = {'samples': len(calib), 't0_spread_ms': round((max(c['t0'] for c in calib) - min(c['t0'] for c in calib)) * 1000, 1) if calib else None,
                                    'max_match_err': max((c['match_err'] for c in calib), default=None),
                                    'min_runner_up_err': min((c['runner_up_err'] for c in calib), default=None),
                                    'first_hls_frame_after_playing_s': round(t0 - tx.playing_at, 3) if tx.playing_at else None,
                                    'detail': calib}
        # Latencia, intervalo e taxa so na janela sem carga: sob carga o proprio coletor pode
        # ficar sem atendimento e perder segmentos.
        window = [s['t'] for s in sampler.samples if s['phase'] == 'steady']
        steady_segs = [s for s in segs if window and min(window) - 1 <= s['seen'] <= max(window)]
        avail, bitrates, offsets, gaps = [], [], [], []
        for a, b in zip(steady_segs, steady_segs[1:]):
            if t0:
                # instante em que o segmento aparece - instante de captura do seu ultimo quadro
                avail.append(a['seen'] - (t0 + (a['video_pts'] - v0) / 90000 + a['extinf']))
            bitrates.append(a['bytes'] * 8 / a['extinf'] / 1e6)
            gaps.append(b['seen'] - a['seen'])
        for s in segs:
            if s.get('audio_pts') is not None:
                offsets.append((s['audio_pts'] - s['video_pts']) / 90)
        raw['segments'] = {'count': len(steady_segs), 'missing': sum(b['seq'] - a['seq'] - 1 for a, b in zip(steady_segs, steady_segs[1:])),
                           'extinf_s': describe([s['extinf'] for s in segs], 's'),
                           'publication_interval_s': describe(gaps, 's'),
                           'availability_latency_s': describe(avail, 's'),
                           'bitrate_mbps': describe(bitrates, 'Mbit/s'),
                           'av_offset_ms': describe(offsets, 'ms', 1)}
        if len(offsets) > 2:
            xs = [(s['seen'] - segs[0]['seen']) / 60 for s in segs if s.get('audio_pts') is not None]
            raw['segments']['av_drift_ms_per_min'] = round(statistics.linear_regression(xs, offsets).slope, 3)
        raw['segment_list'] = segs
        raw['resources_steady'] = resources(sampler.samples, 'steady')
        steady = [s for s in sampler.samples if s['phase'] == 'steady' and s.get('server')]
        if steady:
            raw['memory_trend_mb'] = {k: [round(steady[0][k]['rss_mb'], 1), round(steady[-1][k]['rss_mb'], 1)] for k in ('server', 'ingest', 'transmitter') if steady[0].get(k) and steady[-1].get(k)}
    finally:
        sampler.stop.set()
        for p in procs:
            p.kill()
        raw['samples'] = sampler.samples
        (out / 'raw.json').write_text(json.dumps(raw, indent=1, default=str), encoding='utf-8')
        if lesson_id:
            teacher.call('POST', f'/api/lessons/{lesson_id}/stop', {})
        if users:
            values = settings()
            ids = ','.join(str(int(v)) for v in users)
            sql = f'DELETE FROM edustream.lessons WHERE teacher_id IN ({ids}); DELETE FROM edustream.users WHERE id IN ({ids});'
            psql = Path(values.get('POSTGRES_HOME', 'C:/Program Files/PostgreSQL/17')) / 'bin/psql.exe'
            subprocess.run([str(psql), '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], env=values, capture_output=True)
    summary = {k: v for k, v in raw.items() if k not in ('samples', 'segment_list')}
    (out / 'resumo.json').write_text(json.dumps(summary, indent=1, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(summary, indent=1, ensure_ascii=False))
    print('Resultados em', out)


if __name__ == '__main__':
    main()
