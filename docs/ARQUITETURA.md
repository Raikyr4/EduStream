# EduStream — arquitetura do MVP

Esta é a visão técnica resumida. A [especificação completa](ESPECIFICACAO.md) reúne requisitos, origem de cada interpretação, [decisões detalhadas](DECISOES.md), funcionalidades e rastreabilidade.

O diagrama descreve dois atores: o **professor**, que inicia e encerra a aula na *Aplicação EduStream Transmissor*, e o **aluno**, que acessa a aula no *Cliente EduStream* e a reproduz. No computador do professor, a webcam e o microfone alimentam uma *Pipeline GStreamer* controlada pelo transmissor. A pipeline envia o *fluxo multimídia* ao *Servidor de Sinalização/Streaming*, que o transmite pela rede ao computador do aluno.

## Correspondência com a implementação

| Diagrama | Implementação | Onde |
|---|---|---|
| Computador do Professor | Executável `edustream-transmissor.exe` + GStreamer instalados na máquina do professor | `transmissor/` |
| Aplicação EduStream Transmissor | App C++ com página de controle local (`http://localhost:8090`) — login do professor, escolha da aula e dos dispositivos, **Iniciar aula / Encerrar aula** | `transmissor/src/main.cpp`, `front/src/transmitter/` |
| Professor → “Inicia/encerra aula” | Botões do Transmissor → sinalização `POST /api/lessons/:id/start` e `/stop` no servidor | `Transmitter::start/stop` |
| Transmissor → “Controla pipeline” | Transmissor inicia, supervisiona e encerra o processo `gst-launch-1.0` local | `process.hpp`, `pipelines.hpp` |
| Captura de Vídeo Webcam | `mfvideosrc` (Media Foundation), webcam escolhida ou padrão | `capturePipeline` |
| Captura de Áudio Microfone | `wasapi2src` (WASAPI), microfone escolhido ou padrão | `capturePipeline` |
| Pipeline GStreamer | Conversão/escala → H.264 (x264) + AAC → MPEG-TS | `capturePipeline` |
| “Fluxo multimídia” | SRT (UDP) com criptografia AES-128 e senha de uso único, do transmissor ao servidor | `srtsink` → `srtsrc` |
| Serviço de Streaming / Servidor de Sinalização/Streaming | `edustream.exe`: API de sinalização (estados da aula, endpoint e senha de ingestão), ingestão SRT, reempacotamento HLS sem recodificar e distribuição HTTP | `back/src/streaming.hpp`, `ingestPipeline` |
| “Transmissão” → Rede / Internet → “Fluxo da aula” | HLS (playlist + segmentos MPEG-TS) por HTTP autenticado | `GET /media/...` |
| Computador do Aluno / Cliente EduStream | React no navegador, perfil aluno, catálogo e sala `/#/aula/:id` | `front/src/` |
| Aluno → “Acessa aula” | Login, catálogo ou link da sala | `Dashboard.jsx`, `Room.jsx` |
| Reprodutor Áudio/Vídeo | `hls.js` / HLS nativo no elemento `<video>` | `Player.jsx` |

## Fluxo de uma aula

```text
COMPUTADOR DO PROFESSOR                     SERVIÇO DE STREAMING                    COMPUTADOR DO ALUNO
┌──────────────────────────────┐            ┌───────────────────────────────┐        ┌────────────────────────┐
│ Professor                    │            │ Servidor de Sinalização/      │        │ Aluno                  │
│   │ inicia/encerra aula      │ (1) HTTP   │ Streaming (edustream.exe)     │        │   │ acessa aula        │
│   ▼                          │──────────▶ │  API: start/stop, estados,    │ (5)    │   ▼                    │
│ EduStream Transmissor        │ (2) porta  │  porta + senha SRT            │◀────── │ Cliente EduStream      │
│   │ controla pipeline        │◀────────── │                               │ estado │  (React)               │
│   ▼                          │  + senha   │  Ingestão GStreamer:          │        │   │ reproduz mídia     │
│ Webcam ─┐                    │            │  srtsrc → tsdemux → hlssink2  │ (6)    │   ▼                    │
│ Micro  ─┴▶ Pipeline GStreamer│ (3) SRT    │  (sem recodificar)            │──────▶ │ Reprodutor (hls.js)    │
│   H.264 + AAC → MPEG-TS ─────┼──────────▶ │        │ (4) HLS              │  HLS   │                        │
└──────────────────────────────┘            │        ▼                      │        └────────────────────────┘
                                            │  runtime/<chave>/index.m3u8   │
                                            │  PostgreSQL (schema edustream)│
                                            └───────────────────────────────┘
```

1. O professor clica **Iniciar aula** no Transmissor, que chama `POST /api/lessons/:id/start` com sua sessão.
2. O servidor confere a propriedade da aula, abre uma ingestão SRT numa porta livre (`SRT_PORT`…), gera senha e `stream_key` novas e marca a aula como `starting`. A resposta traz porta e senha.
3. O Transmissor inicia a pipeline local (webcam + microfone → H.264/AAC → MPEG-TS) e envia o fluxo por SRT ao servidor.
4. A ingestão do servidor demultiplexa e grava HLS; quando a primeira playlist surge, o monitor marca a aula `live`.
5. O aluno vê o estado pela API (consulta a cada 4–5 s) e o player começa a carregar a playlist.
6. O servidor entrega playlist e segmentos aos alunos autenticados.

Para encerrar, o professor clica **Encerrar aula** no Transmissor: o servidor marca `ended`, fecha a ingestão e apaga a presença; o Transmissor para a pipeline.

## Estados da aula

`ready → starting → live → ended`, com `failed` quando a mídia não chega em 30 s, o transmissor para de enviar por 10 s, a ingestão termina ou o servidor reinicia. Uma aula `failed` admite nova tentativa pelo Transmissor; `ended` não pode ser reiniciada. Apenas o professor proprietário inicia/encerra.

## Módulos

**Servidor (`back/`) — monólito modular**

- `main.cpp`: composição, rotas HTTP, limites e tratamento de erros; serve `front/dist` (exceto `transmissor.html`).
- `streaming.hpp`: sinalização de início/fim, alocação de portas SRT, ingestões supervisionadas e monitor (`starting → live`, quedas, tempo limite).
- `pipelines.hpp`: pipelines GStreamer do transmissor e da ingestão (compartilhado com o transmissor).
- `process.hpp`: processos filhos com Job Object, citação segura de argumentos e localização do GStreamer.
- `auth.hpp`, `lessons.hpp`, `database.hpp`: contas e sessões, aulas/chat/presença, acesso libpq parametrizado e migrations em ordem.

**Transmissor (`transmissor/`)**

- `main.cpp`: cliente de sinalização (login de professor, aulas, start/stop), descoberta de dispositivos (`gst-device-monitor-1.0`), pipeline de captura supervisionada, monitor do estado e página local restrita a `127.0.0.1`.

**Frontend (`front/`)**

- `index.html` → Cliente EduStream: `AuthScreen`, `Dashboard`, `Room`, `CreateLesson`, `Player` (servido pelo servidor).
- `transmissor.html` → página do Transmissor: `src/transmitter/` (servida pelo transmissor).

## Limites explícitos do MVP

- O professor precisa executar o Transmissor e ter GStreamer no seu computador; o navegador não captura câmera diretamente.
- Até `SRT_PORTS` (padrão 10) aulas ao vivo simultâneas por servidor; vários alunos consomem o mesmo HLS. Não foram realizados testes de carga.
- Histórico guarda metadados e chat, **não gravações**. A ingestão mantém no máximo 12 segmentos; diretórios de sessões encerradas ficam em `back/runtime/` e podem ser limpos com o servidor parado.
- Chat e estados usam consulta periódica (4–5 s); presença é atualizada a cada 15 s.
- A detecção de queda do transmissor leva até ~10 s; não há retomada automática.
- Código específico de Windows (processos, dispositivos). Portabilidade Linux/macOS não foi implementada.

## Segurança implementada

Consultas parametrizadas, bcrypt, senha do banco fora do código, cookie HttpOnly/SameSite=Strict, expiração de sessão, autorização por papel/propriedade, verificação de Origin nas mutações, limite de tentativas de autenticação e de payload. A ingestão SRT exige a senha de uso único entregue apenas ao proprietário. As rotas de mídia exigem sessão e a `stream_key` da tentativa atual. O Transmissor só aceita conexões de `127.0.0.1` com `Host`/`Origin` de loopback e só controla a câmera de contas de professor. React escapa as mensagens do chat.

Para publicar na Internet: domínio e HTTPS em proxy reverso, `COOKIE_SECURE=true`, liberar as portas UDP SRT no firewall, TLS no cliente do Transmissor, restringir cadastro de professores, usuário de banco com privilégios mínimos, proteção adicional contra abuso, retenção de dados e dimensionamento. Nada foi publicado externamente por este projeto.

## Referências técnicas

- [GStreamer: srtsink/srtsrc](https://gstreamer.freedesktop.org/documentation/srt/index.html)
- [GStreamer: hlssink2](https://gstreamer.freedesktop.org/documentation/hls/hlssink2.html)
- [GStreamer: mfvideosrc](https://gstreamer.freedesktop.org/documentation/mediafoundation/mfvideosrc.html) e [wasapi2src](https://gstreamer.freedesktop.org/documentation/wasapi2/wasapi2src.html)
- [cpp-httplib](https://github.com/yhirose/cpp-httplib)
- [hls.js](https://github.com/video-dev/hls.js)
