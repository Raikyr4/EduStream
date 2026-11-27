# API

Há duas APIs: a do **Servidor de Sinalização/Streaming** (`back/`, porta 8080, mesma origem do Cliente EduStream) e a **API local do Transmissor** (`transmissor/`, `127.0.0.1:8090`, usada só pela página do Transmissor).

## Servidor de Sinalização/Streaming

As rotas usam JSON; `/media` devolve playlist ou segmentos. Erros tratados pela aplicação retornam `{ "error": "mensagem" }`; rejeições geradas pela biblioteca HTTP, como excesso de payload, podem usar outro corpo. IDs e contadores são strings, preservando a precisão de BIGINT. Rotas protegidas respondem 401 sem cookie de sessão. Mutações com `Origin` de outro host recebem 403.

Veja [requisitos](REQUISITOS.md), [regras de campos](FUNCIONALIDADES.md) e [rastreabilidade](RASTREABILIDADE.md) para permissões, critérios de aceitação e cobertura de testes. Os limites de texto no C++ são medidos em bytes UTF-8.

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/register` | `{name,email,password,role}`; role `teacher` ou `student`; cria sessão |
| POST | `/api/auth/login` | `{email,password}`; cria sessão |
| GET | `/api/auth/me` | Usuário autenticado |
| POST | `/api/auth/logout` | Revoga sessão |
| GET | `/api/health` | Banco, GStreamer do servidor, `ingest: "SRT"`, `distribution: "HLS"`, aulas com ingestão ativa e capacidade |
| GET | `/api/lessons` | Até 200 aulas: ao vivo, conectando, prontas e demais |
| POST | `/api/lessons` | Professor: `{title,subject,description}` |
| GET | `/api/lessons/:id` | Detalhes, estado e presença |
| POST | `/api/lessons/:id/start` | **Sinalização “Inicia aula”** — professor proprietário: `{source:"camera"}` ou `{source:"test"}`. Abre a ingestão, marca `starting` e responde `{lesson, ingest:{protocol:"srt", port, passphrase, pbkeylen, latency, timeout}}` |
| POST | `/api/lessons/:id/stop` | **Sinalização “Encerra aula”** — professor proprietário; aceita `starting`, `live` ou `failed` e marca `ended` |
| POST | `/api/lessons/:id/heartbeat` | Atualiza presença do aluno, somente ao vivo |
| GET | `/api/lessons/:id/messages` | Últimas 100 mensagens em ordem cronológica |
| POST | `/api/lessons/:id/messages` | `{body}` de 1 a 1.000 bytes UTF-8, somente ao vivo |
| GET | `/media/:id/:stream_key/index.m3u8` | Playlist HLS autenticada (somente `live`) |
| GET | `/media/:id/:stream_key/segment00000.ts` | Segmento MPEG-TS autenticado |

**Respostas do início:** 400 fonte inválida; 403 não proprietário; 409 aula `live` ou `ended`; 503 GStreamer ausente no servidor, porta de ingestão indisponível ou limite de aulas simultâneas. Um novo `start` numa aula `starting` substitui a tentativa pendente (nova porta, senha e `stream_key`).

**Ingestão SRT:** o transmissor conecta como *caller* em `srt://<host do servidor>:<port>?passphrase=<passphrase>&pbkeylen=16&latency=<latency>` e envia MPEG-TS com H.264 + AAC. A aula passa a `live` quando a primeira playlist é gravada; passa a `failed` se nada chegar em `timeout` segundos ou se o fluxo parar por `INGEST_STALE_TIMEOUT` segundos. A senha nunca aparece em `GET /api/lessons*`.

## API local do Transmissor

Escuta somente em `127.0.0.1`. Requisições com `Host` que não seja `localhost`/`127.0.0.1`/`[::1]`, ou POST com `Origin` externo, recebem 403. `GET /` redireciona para `/transmissor.html`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/local/state` | `{server, user, gstreamer, phase, lesson, error, source, video, audio, log}`; `phase`: `idle`, `connecting`, `live`, `error` |
| POST | `/local/login` | `{server,email,password}`; autentica no servidor; apenas professores (403 para alunos) |
| POST | `/local/logout` | Encerra a sessão no servidor (bloqueado durante uma transmissão) |
| GET | `/local/lessons` | Aulas do professor que não foram encerradas |
| POST | `/local/lessons` | Cria aula no servidor: `{title,subject,description}` |
| GET | `/local/devices[?refresh=1]` | `{video:[{id,name}], audio:[{id,name}]}` — webcams e microfones deste computador |
| POST | `/local/start` | `{lesson_id, source:"camera"|"test", video:"default"|id, audio:"default"|id}`: sinaliza o início no servidor e inicia a pipeline local |
| POST | `/local/stop` | Sinaliza o encerramento no servidor e para a pipeline |
