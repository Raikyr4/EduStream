# Validação realizada

A [matriz de rastreabilidade](RASTREABILIDADE.md) relaciona cada requisito às evidências, distinguindo teste executado, inspeção de código e validação pendente.

## Revisão de 02/12/2026: fluxo com vínculo e medição dos RNFs

Ambiente: notebook com Windows 11 x64, processador Intel de 12 threads e 32 GB de RAM; LLVM-MinGW 20260922 (C++17); GStreamer 1.28 (`.tools/gstreamer`); PostgreSQL 17.7 portátil (`.tools/pgsql`); Google Chrome 158 sem interface (Playwright). **Servidor, transmissor e aluno rodaram no mesmo computador**, então a rede é a interface de loopback: os números abaixo não incluem perda, atraso ou limite de banda de uma rede real.

### Testes funcionais

- **B01 — build** do commit `ed5c7d0` (servidor, transmissor e frontend) sem erros.
- **`python tests/integration.py`: 7 testes aprovados** (T01–T05, T07, T08).
- **`npm run test:e2e`: aprovado no Chrome** (T06) com o fluxo atual: o professor vincula o Transmissor pelo código, escolhe o sinal de teste no estúdio e clica em **Iniciar transmissão**; o vídeo toca a 1280×720 para professor e aluno; a mensagem do aluno chega; **Encerrar transmissão** encerra a aula para o aluno e para o Transmissor; o vínculo é removido; a largura de 390 px não transborda.
- **V01 — captura física:** a equipe validou manualmente a imagem da webcam e o áudio do microfone reais pelo fluxo completo.

### Medição dos requisitos não funcionais (N01)

Script: [`tests/nfr/measure.py`](../tests/nfr/measure.py), com a sonda do aluno em [`tests/nfr/player_latency.mjs`](../tests/nfr/player_latency.mjs). Resultados brutos em `tests/artifacts/nfr/20261202-144038/` (`raw.json`, `resumo.json`).

**Método.** A aula usa a mesma cadeia de codificação do Transmissor (`capturePipeline`: x264 1.800 kbit/s, GOP de 60 quadros, AAC 128 kbit/s, MPEG-TS, SRT com senha e latência de 200 ms), mas a fonte de vídeo é um fundo preto em que o `clockoverlay` desenha o minuto e o segundo do relógio do computador. No Chrome, o player real do EduStream (hls.js) é observado quadro a quadro (`requestVideoFrameCallback`): o instante em que o segundo muda na tela, menos o segundo desenhado, é a latência de ponta a ponta (a troca de minuto resolve a parte inteira). No servidor, um coletor consulta a playlist a cada 25 ms e baixa cada segmento; o instante de captura de cada segmento é lido do relógio gravado na própria imagem (os dígitos são reconhecidos por comparação com modelos desenhados pelo `textoverlay`, com erro de casamento zero nas 15 amostras e dispersão de ±6 ms). CPU e memória são amostradas a cada 1 s com `psutil` (percentual de **um** núcleo).

| RNF | Medida | Resultado |
|---|---|---|
| RNF06 | Latência de ponta a ponta, captura → quadro exibido ao aluno (300 s, 299 amostras) | **8,73 s** de média; desvio de 17 ms; p95 8,74 s |
| RNF06 | Parcela do servidor: captura → segmento publicado na playlist (152 segmentos) | **2,37 s** (p50); p95 2,40 s |
| RNF06 | Parcela do player: buffer à frente da posição de reprodução | 5,5 s em média (3 segmentos, `liveSyncDurationCount = 3`) |
| RNF06 | Entrada do aluno: abrir a sala → primeiro quadro | 2,75 s |
| RNF06 | Partida: clique em iniciar → aula `live` | 6,0 s (novas tentativas: 5,1 s e 7,6 s) |
| RNF07 | Duração dos segmentos (`EXTINF`) | 2,000 s ± 0,003 s; intervalo de publicação 2,000 s (p50), p95 2,02 s |
| RNF07 | Taxa de bits do fluxo (vídeo + áudio + MPEG-TS) | 0,42 Mbit/s com o sinal de teste (bola); 0,46 com o relógio; **1,90 Mbit/s** com ruído (pior caso), dentro do teto configurado de 1,8 + 0,128 Mbit/s mais o cabeçalho TS |
| RNF05 | Desalinhamento áudio/vídeo (primeiro PTS de cada segmento) | 3 a 19 ms (média 11 ms), menor que um quadro (33 ms); deriva de 0,006 ms/min em ~10 min |
| RNF05/RNF09 | Continuidade da reprodução sem carga (300 s) | 0 travamentos (`waiting`), 0 quadros descartados de 9.004, 0 segmentos perdidos |
| RNF08 | CPU e memória do transmissor (pipeline de captura) | 18% de um núcleo com a bola, 31% (p50) com ruído; 62 MB |
| RNF08 | CPU e memória da ingestão no servidor (por aula) | 2,6% de um núcleo; 39 MB |
| RNF08 | CPU e memória de `edustream.exe` | 3,9% de um núcleo; 13 MB, estáveis ao longo da medição (13,0 → 12,9 MB) |
| RNF09 | Queda do transmissor → aula `failed` | 5,5 s e 5,7 s (limite configurado: 10 s) |
| RNF09 | Encerramento | resposta em 23 ms; a playlist passa a responder 404, inclusive a chave da tentativa anterior |

**Carga (RNF08).** Dez espectadores HLS simulados (Python) recarregam a playlist a cada 2 s e baixam cada segmento novo, por 80 s, com a sonda de latência no Chrome em paralelo:

| Espectadores | Erros | Segmentos entregues | Tempo da playlist (p95) | Tempo do segmento (p95) | Latência no Chrome |
|---|---|---|---|---|---|
| 10 | 0 | 440 (todos) | 11 ms | 29 ms | 9,6 s, sem travamentos |

**Limites da medição.** Tudo rodou num só computador e por loopback. Rede real, NAT/firewall e Wi-Fi não foram exercitados. A fonte é sintética: a webcam acrescenta a captura (`mfvideosrc`) e uma imagem com mais movimento, que eleva a taxa de bits e a CPU do x264 para perto do caso com ruído. A latência medida não inclui o atraso de exibição do monitor nem o de captura da câmera.

Para repetir (servidor iniciado, ~13 min):

```powershell
python tests/nfr/measure.py --probe 300 --levels 10
```

## Revisão de aderência ao diagrama (26/11/2026)

Ambiente: Windows 11 x64, LLVM-MinGW 20260922 (C++17), Node.js 26.13, GStreamer 1.28.6 (instalação oficial em `C:\Program Files\gstreamer`), Chrome do painel de navegação do app.

Executado nesta revisão:

- **B01 — build:** `edustream.exe` (servidor), `edustream-transmissor.exe` e `pipeline-smoke.exe` compilam sem erros e sem avisos de `-Wall -Wextra` no código do projeto; frontend compilado em duas páginas (`index.html` e `transmissor.html`).
- **S01 — `pipeline-smoke.exe`:** as pipelines reais do transmissor (sinal de teste → H.264/AAC → MPEG-TS → `srtsink` com senha) e do servidor (`srtsrc` → `tsdemux` → `hlssink2`) geraram playlist e segmentos MPEG-TS válidos (byte de sincronismo 0x47, ~100 KB por segmento de 2 s), numa pasta com espaços no caminho.
- **M01 — `gst-discoverer-1.0`** sobre um segmento produzido após o SRT: H.264 Constrained Baseline 1280×720 a 30 fps, proporção 1:1, e AAC estéreo 48 kHz.
- Ingestão SRT: quando o transmissor é encerrado à força, o `srtsrc` do servidor **não** termina sozinho; por isso o monitor detecta o fluxo parado pela playlist (ADR11).
- **Transmissor isolado:** `/local/devices` listou a webcam “ACER HD User Facing” e os microfones do computador, sem incluir dispositivos de *loopback*; `Host` externo e `Origin` externo receberam 403; iniciar sem login recebeu 401; servidor inacessível recebeu 502 com mensagem.
- **Interface do Transmissor** servida pelo próprio executável, verificada no navegador contra um servidor simulado (somente para a tela): login, escolha de aula/fonte/dispositivos, estados “Conectando” e “Ao vivo”, encerramento, e largura de 375 px sem transbordamento horizontal. Nenhum processo GStreamer ficou ativo após encerrar.

- **Servidor com PostgreSQL 17 local:** iniciou, aplicou `001_initial.sql` e `002_signaling.sql` e respondeu `/api/health` com banco conectado, GStreamer disponível, ingestão SRT e distribuição HLS. `stop.ps1` encerrou o processo iniciado com `-Background`.
- **`python tests/integration.py`: 7 testes aprovados** (T01–T05, T07, T08). Eles cobrem autenticação e validação, permissões, sinalização `start` → `starting`, uma pipeline real de transmissor enviando por SRT, promoção a `live`, playlist e segmento MPEG-TS protegidos, presença, chat, encerramento, detecção da queda do transmissor com nova tentativa, e a aplicação Transmissor real controlando a aula.
- **`npm run test:e2e`: aprovado no Chrome** (T06). O professor cria a sala na web, entra no Transmissor, escolhe a aula e o sinal de teste e clica em **Iniciar aula** até chegar a “Ao vivo”. O vídeo toca a 1280×720 para o professor e o aluno, o som é ativado e a mensagem do aluno chega ao professor. O professor encerra pelo Transmissor e o aluno vê “Esta aula foi encerrada”. A largura de 390 px não apresenta transbordamento. As capturas estão em `tests/artifacts/` (`transmissor.png`, `transmissor-ao-vivo.png`, `room.png`, `mobile.png`).
- Defeito encontrado e corrigido pelo T08: o Transmissor rejeitava POST de origem externa antes de ler o corpo da requisição, e o Windows derrubava a conexão em vez de responder 403. A validação passou para dentro do handler, como já fazia o servidor.

Para repetir:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1 -Background
python tests/integration.py
cd front; npm run test:e2e
```

## Validação anterior (versão sem Transmissor)

Registrada em 24/09/2026 com captura feita pelo próprio servidor: 5 testes de integração e o fluxo E2E aprovados no Chrome, layout móvel em 390×844 e segmentos H.264 + AAC. Essa validação não cobre a arquitetura atual (transmissor separado e ingestão SRT).

## Não verificado

Testes automatizados com câmera/microfone físicos (os automatizados usam `videotestsrc` + `audiotestsrc`; a captura física foi conferida manualmente, V01), medições entre computadores diferentes e por rede real, travessia de firewall/NAT pelo SRT, HTTPS de ponta a ponta com proxy reverso, Safari/Firefox e exposição à Internet. Para conferir a captura física localmente, execute com o servidor parado:

```powershell
cd back; .\build\pipeline-smoke.exe --camera
```

Ele liga a webcam e o microfone padrão por alguns segundos e grava o resultado em `tests/artifacts/pipeline smoke/`.
