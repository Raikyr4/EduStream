# Matriz de rastreabilidade

Esta matriz permite seguir o caminho **fonte → requisito → decisão → implementação → evidência**. A numeração dos requisitos está em [REQUISITOS.md](REQUISITOS.md), e a das decisões em [DECISOES.md](DECISOES.md).

## 1. Diagrama e instruções do usuário

| Fonte | Requisitos relacionados | Decisões | Correspondência e diferença |
|---|---|---|---|
| D01 — Professor | RF01, RF02, RF09 | ADR14 | Perfil professor; cadastro/autorização foram acrescentados |
| D02 — Inicia/encerra aula | RF01, RF02, RF28 | ADR04, ADR10, ADR25 | Botões “Iniciar transmissão”/“Encerrar transmissão” do estúdio → comando ao Transmissor vinculado → sinalização `start`/`stop` |
| D03 — Computador do professor | RF01–RF05, RNF25 | ADR04, ADR07 | `edustream-transmissor.exe` + GStreamer no computador do professor; servidor separado (pode estar em outra máquina) |
| D04 — Microfone/áudio | RF04, RF05, RNF05 | ADR07, ADR08 | `wasapi2src` com microfone escolhido e cadeia AAC; validação de áudio físico pendente |
| D05 — Webcam/vídeo | RF03, RF05, RNF07 | ADR07, ADR08 | `mfvideosrc` com webcam escolhida e cadeia H.264; detecção da webcam verificada, imagem física pendente |
| D06 — Pipeline GStreamer | RF05, RNF05, RNF07 | ADR06–ADR08 | `capturePipeline` executada pelo transmissor |
| D07 — Controla pipeline | RF01, RF02, RF21–RF23 | ADR06, ADR10, ADR11 | Transmissor inicia/supervisiona/encerra o processo GStreamer local (Job Object) |
| D08 — Fluxo multimídia | RF05, RF06 | ADR04, ADR05, ADR08, ADR24 | MPEG-TS (H.264 + AAC) por SRT criptografado do transmissor ao servidor |
| D09 — Servidor de sinalização/streaming | RF06, RF21, RF22 | ADR04, ADR05, ADR10, ADR11 | `edustream.exe`: sinalização via API (estados, porta e senha de ingestão), ingestão SRT → HLS e distribuição; não há WebRTC |
| D10 — Rede/Internet/fluxo da aula | RF06, RNF06, RNF14 | ADR05, ADR16, ADR21 | SRT (UDP) até o servidor e HLS/HTTP até o aluno; publicação na Internet não configurada |
| D11 — Aluno acessa aula | RF07; RF11/RF19 como concretização adicional | ADR03, ADR14, ADR19 | Catálogo, link e login são escolhas de experiência |
| D12 — Computador do aluno/cliente | RF07, RF08, RNF03 | ADR03, ADR09 | Navegador com React |
| D13 — Reproduz mídia/reprodutor A/V | RF08, RNF05–RNF07 | ADR08, ADR09 | hls.js/HTML video, com buffer |
| U01 — C++ | RNF02 | ADR02, ADR21 | Backend C++17 |
| U02 — React permitido | RNF03 | ADR03 | React adotado |
| U03 — Monólito modular e pastas | RNF01, RNF23 | ADR01, ADR04 | `front/`, `back/` (servidor monolítico) e `transmissor/` (computador do professor) |
| U04 — PostgreSQL local | RNF04, RNF16, RNF22 | ADR12, ADR13, ADR21 | Schema próprio e credenciais externas ao código |

Autenticação, organização do catálogo, histórico, chat, presença, testes sintéticos e design responsivo não têm caixas ou setas equivalentes na imagem. São adições documentadas, não elementos omitidos no desenho original.

## 2. Evidências disponíveis

| Código | Evidência | O que de fato demonstra |
|---|---|---|
| T01 | [test_01_authentication_and_validation](../tests/integration.py) | Acesso anônimo rejeitado, sessão reconhecida, campo inválido, caracteres SQL, Origin externo e `transmissor.html` não servido pelo servidor |
| T02 | [test_02_role_and_ownership](../tests/integration.py) | Aluno não cria nem encerra; outro professor não inicia aula alheia; fonte inválida; encerrar aula não iniciada |
| T03 | [test_03_signaling_srt_ingest_and_hls](../tests/integration.py) | Sinalização `start` (`starting` + porta/senha), senha ausente da API pública, pipeline real de transmissor por SRT, promoção a `live`, playlist e segmento MPEG-TS, mídia protegida e rejeição de segundo início |
| T04 | [test_04_presence_and_chat](../tests/integration.py) | Heartbeat refletido na contagem, persistência e consulta do texto enviado |
| T05 | [test_05_stop_and_logout](../tests/integration.py) | Estado encerrado, mídia indisponível, reinício/envio posterior rejeitados e sessão revogada |
| T06 | [Fluxo E2E no Chrome](../front/e2e/edustream.spec.js) | Professor cria a sala, vincula o Transmissor por código, inicia pelo estúdio com sinal de teste; vídeo a 1280×720 no professor e no aluno, unmute, conversa, encerramento pelo estúdio refletido no aluno e no Transmissor, desvínculo e viewport móvel |
| T07 | [test_06_transmitter_disconnect_is_detected](../tests/integration.py) | Queda abrupta do transmissor detectada (`failed` com mensagem) e nova tentativa permitida |
| T08 | [test_07_transmitter_application_controls_the_lesson](../tests/integration.py) | Aplicação Transmissor real: login só de professor, bloqueio de Origin externo, lista de aulas, início (`connecting` → `live`), HLS disponível ao aluno e encerramento |
| S01 | [pipeline-smoke](../tests/pipeline_smoke.cpp) | Pipelines reais do transmissor e do servidor (mesmo código de `pipelines.hpp`) geram HLS por SRT, em pasta com espaços, sem banco |
| N01 | [Medição de RNFs](../tests/nfr/measure.py) | Latência de ponta a ponta lida do relógio desenhado na imagem, publicação dos segmentos, taxa de bits, PTS de áudio/vídeo, CPU/RAM, carga com 10 espectadores, queda e encerramento; tudo num computador, por loopback |
| V01 | [Validação manual](VALIDACAO.md) | Imagem da webcam e áudio do microfone físicos conferidos pela equipe no fluxo completo |
| M01 | [Inspeção registrada da mídia](VALIDACAO.md) | `gst-discoverer` identificou H.264, AAC, dimensões e taxa no segmento gerado após o SRT |
| B01 | [Build registrado](VALIDACAO.md) | Compilação do servidor, do transmissor e do frontend no ambiente local |
| IC | Inspeção de código | Comportamento presente no código, sem afirmar teste específico de execução |
| P | Pendente | Não há evidência de validação prática para a condição descrita |

T01–T05, T07 e T08 são métodos de teste de integração; T06 é um teste E2E com várias verificações; S01 é um executável de teste. M01 e B01 são verificações técnicas registradas. T01–T08 e B01 foram executados e aprovados em 02/12/2026; S01 e M01, em 26/11/2026. N01 e V01 são de 02/12/2026. Detalhes em [VALIDACAO.md](VALIDACAO.md).

## 3. Requisitos funcionais → implementação e validação

| RF | Funcionalidades | Local principal | Evidência e ressalvas |
|---|---|---|---|
| RF01 | F10, F11 | [Studio.jsx](../front/src/Studio.jsx), [transmitters.hpp](../back/src/transmitters.hpp), [transmissor/main.cpp](../transmissor/src/main.cpp), [streaming.hpp](../back/src/streaming.hpp) | T03, T06 (pelo estúdio), T08 (pela página local) com fonte `test` |
| RF02 | F13 | [Studio.jsx](../front/src/Studio.jsx), [transmissor/main.cpp](../transmissor/src/main.cpp), [streaming.hpp](../back/src/streaming.hpp) | T05, T06, T08 |
| RF03 | F10 | [pipelines.hpp](../back/src/pipelines.hpp), [transmissor/main.cpp](../transmissor/src/main.cpp) | Lista de webcams verificada; imagem física por V01 (manual) |
| RF04 | F10 | [pipelines.hpp](../back/src/pipelines.hpp), [transmissor/main.cpp](../transmissor/src/main.cpp) | Lista de microfones verificada; áudio físico por V01 (manual) |
| RF05 | F11 | [pipelines.hpp](../back/src/pipelines.hpp) | S01, T03, M01; mídia sintética |
| RF06 | F11, F12 | [streaming.hpp](../back/src/streaming.hpp), [main.cpp](../back/src/main.cpp) | S01, T03, T06 no mesmo computador; P para computadores distintos e rede externa |
| RF07 | F09, F12 | [App.jsx](../front/src/App.jsx), [Room.jsx](../front/src/Room.jsx) | T06; IC para todos os caminhos de erro |
| RF08 | F12 | [Player.jsx](../front/src/Player.jsx) | T06, M01; ativar mute não comprova áudio audível em hardware |
| RF09 | F01, F08, F10 | [auth.hpp](../back/src/auth.hpp), [lessons.hpp](../back/src/lessons.hpp) | T02, T06 |
| RF10 | F08 | [CreateLesson.jsx](../front/src/CreateLesson.jsx), [lessons.hpp](../back/src/lessons.hpp) | T01, T06 |
| RF11 | F04, F05, F09 | [lessons.hpp](../back/src/lessons.hpp), [Dashboard.jsx](../front/src/Dashboard.jsx) | T06 parcial; limite e ordenação por IC |
| RF12 | F05 | [Dashboard.jsx](../front/src/Dashboard.jsx) | IC; sem teste dedicado de busca/filtros |
| RF13 | F04, F06 | [Dashboard.jsx](../front/src/Dashboard.jsx) | IC; screenshot do painel não testa todos os contadores |
| RF14 | F07 | [Dashboard.jsx](../front/src/Dashboard.jsx), [Room.jsx](../front/src/Room.jsx) | T05 testa estado final; filtro de histórico por IC |
| RF15 | F01 | [AuthScreen.jsx](../front/src/AuthScreen.jsx), [auth.hpp](../back/src/auth.hpp) | T06 e preparação de T01–T05; duplicidade por IC |
| RF16 | F02 | [auth.hpp](../back/src/auth.hpp), [AuthScreen.jsx](../front/src/AuthScreen.jsx) | IC; testes existentes fazem cadastro com login automático, não caso dedicado de senha incorreta |
| RF17 | F02 | [auth.hpp](../back/src/auth.hpp), [App.jsx](../front/src/App.jsx) | T01/T06 para sessão; expiração temporal por IC |
| RF18 | F03 | [auth.hpp](../back/src/auth.hpp), [App.jsx](../front/src/App.jsx) | T05 |
| RF19 | F09 | [Room.jsx](../front/src/Room.jsx) | IC; permissão de clipboard não testada especificamente |
| RF20 | F10, CU03 | [pipelines.hpp](../back/src/pipelines.hpp) | S01, T03, T06, M01 |
| RF21 | F11, F14 | [streaming.hpp](../back/src/streaming.hpp), [transmissor/main.cpp](../transmissor/src/main.cpp) | T02, T03 para validação e conflito; demais falhas por IC |
| RF22 | F14 | [streaming.hpp](../back/src/streaming.hpp) | T07 para queda do transmissor; reinício do servidor por IC |
| RF23 | F14 | [Studio.jsx](../front/src/Studio.jsx), [Player.jsx](../front/src/Player.jsx) | T07 (nova tentativa via API); reconexão do player por IC |
| RF24 | F15 | [lessons.hpp](../back/src/lessons.hpp), [Room.jsx](../front/src/Room.jsx) | T04; expiração e múltiplas abas por IC |
| RF25 | F16 | [lessons.hpp](../back/src/lessons.hpp), [Room.jsx](../front/src/Room.jsx) | T04, T05, T06; payload com tags testado como texto persistido, não auditoria XSS completa |
| RF26 | Operação | [main.cpp](../back/src/main.cpp), [streaming.hpp](../back/src/streaming.hpp), [transmissor/main.cpp](../transmissor/src/main.cpp) | IC; `/local/state` usado em T08 |
| RF28 | F10 | [transmitters.hpp](../back/src/transmitters.hpp), [Studio.jsx](../front/src/Studio.jsx), [TransmitterApp.jsx](../front/src/transmitter/TransmitterApp.jsx) | T06 (vínculo, comando e desvínculo); expiração do código e do comando por IC |
| RF27 | F04, F08, F11, F14 | [App.jsx](../front/src/App.jsx), [Room.jsx](../front/src/Room.jsx) | T06 no fluxo feliz; estados de erro por IC |

## 4. Requisitos não funcionais → decisão e evidência

| RNF | Decisões | Evidência e limite |
|---|---|---|
| RNF01 | ADR01, ADR04 | Estrutura de pastas, composição em `main.cpp`, B01/T06 |
| RNF02 | ADR02 | Código C++, scripts/CMake e B01 |
| RNF03 | ADR03, ADR09 | React/Vite e T06 Chrome; demais navegadores P |
| RNF04 | ADR12, ADR13 | Migration SQL, libpq e persistência em T01–T05 |
| RNF05 | ADR05, ADR08, ADR09 | N01: PTS de áudio e vídeo alinhados em 3–19 ms, sem deriva; percepção com fonte física não medida |
| RNF06 | ADR05, ADR08, ADR09 | N01: 8,7 s de ponta a ponta por loopback; rede real P |
| RNF07 | ADR08, ADR09 | M01, T06 e N01 (segmentos e taxa de bits) com fonte sintética |
| RNF08 | ADR08, ADR10 | T03 para conflito; N01 para CPU/RAM e carga com 10 espectadores |
| RNF09 | ADR10, ADR11 | T07 e N01 (queda detectada em ~5,6 s); reinício do servidor por IC |
| RNF10 | ADR15 | SQL bcrypt por IC; sem auditoria criptográfica |
| RNF11 | ADR15 | T01/T05 para sessão/revogação; duração e atributos por IC |
| RNF12 | ADR14, ADR16 | T02/T03; sem pentest |
| RNF13 | ADR13, ADR16 | T01 parcial; limites de volume/rate limit por IC |
| RNF14 | ADR05, ADR16, ADR21, ADR26 | T01 para Origin; HTTPS do Transmissor por IC; implantação HTTPS P |
| RNF15 | ADR06 | S01 (processos com pasta com espaços), encerramento funcional em T05/T06/T08 |
| RNF16 | ADR12, ADR13 | Migration/constraints por IC, persistência em testes; restauração P |
| RNF17 | ADR10, ADR13 | IC e conflito em T03 |
| RNF18 | ADR03, ADR20 | T06, inspeção de telas; sem pesquisa formal de usabilidade |
| RNF19 | ADR20 | T06 em 390×844 e inspeção visual; matriz de dispositivos P |
| RNF20 | ADR20 | IC; auditoria de acessibilidade P |
| RNF21 | ADR06, ADR11, ADR21 | Arquivos/rotas existentes; sem monitoramento contínuo |
| RNF22 | ADR21 | Scripts executados no ambiente; instalação limpa em outra máquina P |
| RNF23 | ADR01–ADR03, ADR09 | IC e B01; sem avaliação quantitativa de manutenibilidade |
| RNF24 | ADR07, ADR22 | S01, T01–T08, N01, comandos reproduzíveis no README |
| RNF26 | ADR25, ADR26 | T06 para vínculo e revogação; hash e DPAPI por IC |
| RNF25 | ADR06, ADR21 | B01/T06 no Windows local; portabilidade não implementada |

## 5. Como usar a matriz em uma apresentação

1. Apresente D01–D13 como evidências visuais, sem atribuir login/chat/HLS ao desenho.
2. Mostre U01–U04 como restrições externas solicitadas.
3. Demonstre CU03 para cobrir o fluxo de mídia sem depender de dispositivos.
4. Explique ADR04 e ADR05: o transmissor no computador do professor envia o fluxo por SRT ao servidor separado, que distribui em HLS — essa é a leitura do caminho Professor → Transmissor → Pipeline → Servidor → Rede → Cliente → Reprodutor.
5. Diferencie testes executados, inspeção de código e validações pendentes usando as tabelas acima.

Mudanças futuras devem atualizar conjuntamente requisito, decisão, funcionalidade e evidência. Novas metas de latência/capacidade precisam de números aprovados e medições próprias; não podem ser inferidas retrospectivamente da imagem.
