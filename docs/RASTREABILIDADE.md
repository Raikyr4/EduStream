# Matriz de rastreabilidade

Esta matriz permite seguir o caminho **fonte → requisito → decisão → implementação → evidência**. A numeração dos requisitos está em [REQUISITOS.md](REQUISITOS.md), e a das decisões em [DECISOES.md](DECISOES.md).

## 1. Diagrama e instruções do usuário

| Fonte | Requisitos relacionados | Decisões | Correspondência e diferença |
|---|---|---|---|
| D01 — Professor | RF01, RF02, RF09 | ADR14 | Perfil professor; cadastro/autorização foram acrescentados |
| D02 — Inicia/encerra aula | RF01, RF02 | ADR06, ADR10 | Botões da sala e controle nativo do processo |
| D03 — Computador do professor | RF03, RF04, RNF25 | ADR04, ADR07 | Captura local no Windows; servidor também roda nesse computador |
| D04 — Microfone/áudio | RF04, RF05, RNF05 | ADR07, ADR08 | `wasapisrc` e cadeia AAC; validação física pendente |
| D05 — Webcam/vídeo | RF03, RF05, RNF07 | ADR07, ADR08 | `ksvideosrc` e cadeia H.264; validação física pendente |
| D06 — Pipeline GStreamer | RF05, RNF05, RNF07 | ADR06–ADR08 | GStreamer preservado como tecnologia de processamento |
| D07 — Controla pipeline | RF01, RF02, RF21–RF23 | ADR06, ADR10, ADR11 | HTTP no controle; Job Object no processo |
| D08 — Fluxo multimídia | RF05, RF06 | ADR04, ADR05, ADR08 | Arquivos HLS produzidos e distribuídos no mesmo host |
| D09 — Servidor de sinalização/streaming | RF06, RF21, RF22 | ADR04–ADR06 | Responsabilidade absorvida pelo C++; não há sinalização WebRTC |
| D10 — Rede/Internet/fluxo da aula | RF06, RNF06, RNF14 | ADR05, ADR16, ADR21 | HTTP implementado; publicação na Internet não configurada |
| D11 — Aluno acessa aula | RF07; RF11/RF19 como concretização adicional | ADR03, ADR14, ADR19 | Catálogo, link e login são escolhas de experiência |
| D12 — Computador do aluno/cliente | RF07, RF08, RNF03 | ADR03, ADR09 | Navegador com React |
| D13 — Reproduz mídia/reprodutor A/V | RF08, RNF05–RNF07 | ADR08, ADR09 | hls.js/HTML video, com buffer |
| U01 — C++ | RNF02 | ADR02, ADR21 | Backend C++17 |
| U02 — React permitido | RNF03 | ADR03 | React adotado |
| U03 — Monólito modular e pastas | RNF01, RNF23 | ADR01, ADR04 | `front/`, `back/` e um servidor de aplicação |
| U04 — PostgreSQL local | RNF04, RNF16, RNF22 | ADR12, ADR13, ADR21 | Schema próprio e credenciais externas ao código |

Autenticação, organização do catálogo, histórico, chat, presença, testes sintéticos e design responsivo não têm caixas ou setas equivalentes na imagem. São adições documentadas, não elementos omitidos no desenho original.

## 2. Evidências disponíveis

| Código | Evidência | O que de fato demonstra |
|---|---|---|
| T01 | [test_01_authentication_and_validation](../tests/integration.py) | Acesso anônimo rejeitado, sessão reconhecida, campo inválido, entrada textual com caracteres SQL e Origin externo |
| T02 | [test_02_role_and_ownership](../tests/integration.py) | Aluno não cria sala e não encerra; outro professor não inicia aula alheia |
| T03 | [test_03_real_media_pipeline](../tests/integration.py) | Geração HLS sintética, playlist, segmento MPEG-TS, mídia protegida e rejeição de segundo início |
| T04 | [test_04_presence_and_chat](../tests/integration.py) | Heartbeat refletido na contagem, persistência e consulta do texto enviado |
| T05 | [test_05_stop_and_logout](../tests/integration.py) | Estado encerrado, mídia indisponível, reinício/envio posterior rejeitados e sessão revogada |
| T06 | [Fluxo E2E no Chrome](../front/e2e/edustream.spec.js) | Cadastro UI, sala, início, vídeo avançando a 1280×720, unmute, conversa entre sessões, encerramento e viewport móvel sem overflow |
| M01 | [Inspeção registrada da mídia](VALIDACAO.md) | `gst-discoverer` identificou H.264, AAC, dimensões e taxa no segmento sintético |
| B01 | [Build registrado](VALIDACAO.md) | Compilação do backend e frontend no ambiente local |
| IC | Inspeção de código nesta revisão documental | Comportamento presente no código, sem afirmar teste específico de execução |
| P | Pendente | Não há evidência de validação prática para a condição descrita |

T01–T05 são cinco métodos de teste; T06 é um teste E2E com várias verificações. M01 e B01 são verificações técnicas registradas, não novos testes automatizados. A atualização desta documentação não repetiu os testes da aplicação, pois não alterou seu código.

## 3. Requisitos funcionais → implementação e validação

| RF | Funcionalidades | Local principal | Evidência e ressalvas |
|---|---|---|---|
| RF01 | F10, F11 | [streaming.hpp](../back/src/streaming.hpp), [Room.jsx](../front/src/Room.jsx) | T03, T06 com fonte `test` |
| RF02 | F13 | [streaming.hpp](../back/src/streaming.hpp), [Room.jsx](../front/src/Room.jsx) | T05, T06 |
| RF03 | F10 | [streaming.hpp](../back/src/streaming.hpp) | IC; P para webcam física |
| RF04 | F10 | [streaming.hpp](../back/src/streaming.hpp) | IC; P para microfone físico |
| RF05 | F11 | [streaming.hpp](../back/src/streaming.hpp) | T03, M01; mídia sintética |
| RF06 | F11, F12 | [main.cpp](../back/src/main.cpp) | T03, T06 no mesmo computador; P para rede externa |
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
| RF20 | F10, CU03 | [streaming.hpp](../back/src/streaming.hpp) | T03, T06, M01 |
| RF21 | F11, F14 | [streaming.hpp](../back/src/streaming.hpp), [main.cpp](../back/src/main.cpp) | T03 para conflito; demais falhas por IC |
| RF22 | F14 | [streaming.hpp](../back/src/streaming.hpp) | IC; não há teste automatizado de queda de processo/reinício |
| RF23 | F14 | [Player.jsx](../front/src/Player.jsx), [streaming.hpp](../back/src/streaming.hpp) | IC; falhas/reconexões não foram induzidas no E2E |
| RF24 | F15 | [lessons.hpp](../back/src/lessons.hpp), [Room.jsx](../front/src/Room.jsx) | T04; expiração e múltiplas abas por IC |
| RF25 | F16 | [lessons.hpp](../back/src/lessons.hpp), [Room.jsx](../front/src/Room.jsx) | T04, T05, T06; payload com tags testado como texto persistido, não auditoria XSS completa |
| RF26 | Operação | [main.cpp](../back/src/main.cpp), [streaming.hpp](../back/src/streaming.hpp) | IC e consultas de saúde registradas na implementação |
| RF27 | F04, F08, F11, F14 | [App.jsx](../front/src/App.jsx), [Room.jsx](../front/src/Room.jsx) | T06 no fluxo feliz; estados de erro por IC |

## 4. Requisitos não funcionais → decisão e evidência

| RNF | Decisões | Evidência e limite |
|---|---|---|
| RNF01 | ADR01, ADR04 | Estrutura de pastas, composição em `main.cpp`, B01/T06 |
| RNF02 | ADR02 | Código C++, scripts/CMake e B01 |
| RNF03 | ADR03, ADR09 | React/Vite e T06 Chrome; demais navegadores P |
| RNF04 | ADR12, ADR13 | Migration SQL, libpq e persistência em T01–T05 |
| RNF05 | ADR05, ADR08, ADR09 | IC; M01 confirma trilhas, não mede sincronismo A/V |
| RNF06 | ADR05, ADR08, ADR09 | Parâmetros por IC; sem medição ponta a ponta |
| RNF07 | ADR08, ADR09 | M01 e T06 com fonte sintética |
| RNF08 | ADR08, ADR10 | T03 para exclusão; retenção por IC; carga P |
| RNF09 | ADR10, ADR11 | IC; queda/reinício em cenários adversos P |
| RNF10 | ADR15 | SQL bcrypt por IC; sem auditoria criptográfica |
| RNF11 | ADR15 | T01/T05 para sessão/revogação; duração e atributos por IC |
| RNF12 | ADR14, ADR16 | T02/T03; sem pentest |
| RNF13 | ADR13, ADR16 | T01 parcial; limites de volume/rate limit por IC |
| RNF14 | ADR05, ADR16, ADR21 | T01 para Origin; HTTPS P |
| RNF15 | ADR06 | IC, encerramento funcional em T05/T06; falha abrupta P |
| RNF16 | ADR12, ADR13 | Migration/constraints por IC, persistência em testes; restauração P |
| RNF17 | ADR10, ADR13 | IC e conflito em T03; estresse concorrente P |
| RNF18 | ADR03, ADR20 | T06, inspeção de telas; sem pesquisa formal de usabilidade |
| RNF19 | ADR20 | T06 em 390×844 e inspeção visual; matriz de dispositivos P |
| RNF20 | ADR20 | IC; auditoria de acessibilidade P |
| RNF21 | ADR06, ADR11, ADR21 | Arquivos/rotas existentes; sem monitoramento contínuo |
| RNF22 | ADR21 | Scripts executados no ambiente; instalação limpa em outra máquina P |
| RNF23 | ADR01–ADR03, ADR09 | IC e B01; sem avaliação quantitativa de manutenibilidade |
| RNF24 | ADR07, ADR22 | T01–T06, comandos reproduzíveis em README |
| RNF25 | ADR06, ADR21 | B01/T06 no Windows local; portabilidade não implementada |

## 5. Como usar a matriz em uma apresentação

1. Apresente D01–D13 como evidências visuais, sem atribuir login/chat/HLS ao desenho.
2. Mostre U01–U04 como restrições externas solicitadas.
3. Demonstre CU03 para cobrir o fluxo de mídia sem depender de dispositivos.
4. Explique ADR04 e ADR05: co-localização do servidor e escolha de HLS são as principais interpretações arquiteturais.
5. Diferencie testes executados, inspeção de código e validações pendentes usando as tabelas acima.

Mudanças futuras devem atualizar conjuntamente requisito, decisão, funcionalidade e evidência. Novas metas de latência/capacidade precisam de números aprovados e medições próprias; não podem ser inferidas retrospectivamente da imagem.
