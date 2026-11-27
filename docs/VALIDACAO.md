# Validação realizada

A [matriz de rastreabilidade](RASTREABILIDADE.md) relaciona cada requisito às evidências, distinguindo teste executado, inspeção de código e validação pendente.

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

Imagem e áudio de câmera/microfone físicos (os testes usam `videotestsrc` + `audiotestsrc`), transmissor e servidor em computadores diferentes, travessia de firewall/NAT pelo SRT, Safari/Firefox, exposição à Internet e testes de carga. Para conferir a captura física localmente, execute com o servidor parado:

```powershell
cd back; .\build\pipeline-smoke.exe --camera
```

Ele liga a webcam e o microfone padrão por alguns segundos e grava o resultado em `tests/artifacts/pipeline smoke/`.
