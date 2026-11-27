# EduStream

Plataforma de aulas ao vivo que implementa o diagrama **“EduStream — Arquitetura do MVP”**: o professor inicia e encerra a aula na **Aplicação EduStream Transmissor**, que controla uma **pipeline GStreamer** com **webcam** e **microfone** no computador dele e envia o **fluxo multimídia** ao **Servidor de Sinalização/Streaming**; o servidor transmite a aula pela rede ao **Cliente EduStream** do aluno, que a reproduz no **reprodutor de áudio/vídeo**.

Tecnologias: C++17 (servidor e transmissor), React (cliente e página do transmissor), GStreamer (captura, codificação e reempacotamento), SRT (fluxo professor → servidor), HLS (servidor → alunos) e PostgreSQL (schema `edustream`).

```text
Computador do Professor                Serviço de Streaming                 Computador do Aluno
Professor ─inicia/encerra─▶ Transmissor   Servidor de Sinalização/Streaming    Aluno ─acessa─▶ Cliente EduStream
Webcam + Microfone ─▶ Pipeline GStreamer ──SRT──▶ ingestão → HLS ──HTTP──▶ Reprodutor (hls.js)
```

## Especificação e documentação do projeto

A [especificação completa](docs/ESPECIFICACAO.md) distingue o que veio da imagem, das instruções do usuário, de inferências técnicas e de funcionalidades acrescentadas na implementação.

- [Arquitetura](docs/ARQUITETURA.md): correspondência de cada caixa e seta do diagrama com o código.
- [Requisitos funcionais e não funcionais](docs/REQUISITOS.md), [decisões](docs/DECISOES.md) (24 registros) e [funcionalidades](docs/FUNCIONALIDADES.md).
- [Matriz de rastreabilidade](docs/RASTREABILIDADE.md), [API](docs/API.md) e [validação realizada](docs/VALIDACAO.md).

## Organização

```text
back/            Servidor de Sinalização/Streaming (monólito modular C++)
  src/           HTTP, autenticação, aulas, sinalização + ingestão SRT → HLS, banco
                 pipelines.hpp e process.hpp são compartilhados com o transmissor
  migrations/    schema e tabelas idempotentes, aplicados em ordem
  runtime/       HLS temporário e logs (ignorados no Git)
transmissor/     Aplicação EduStream Transmissor (C++, computador do professor)
  src/           sinalização com o servidor, dispositivos, pipeline de captura, página local
front/           React: Cliente EduStream (index.html) e página do Transmissor (transmissor.html)
scripts/         preparação, build, servidor, transmissor e parada
tests/           pipeline-smoke (C++), testes de API/streaming (Python) e E2E (Playwright)
docs/            análise do diagrama, decisões, API e validação
.tools/          compilador local (ignorado no Git)
```

## Preparar e compilar

Requisitos no Windows x64: Node.js 22+, Python 3.13, PostgreSQL 17 (no servidor) e [GStreamer 1.24+](https://gstreamer.freedesktop.org/download/) com os plugins SRT, x264, libav, Media Foundation e WASAPI2 (o instalador oficial “complete” os inclui). Na pasta do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build.ps1
```

O setup baixa o LLVM-MinGW para `.tools` (sem trocar o compilador global), reutiliza o GStreamer instalado em `C:\Program Files\gstreamer` (ou instala um bundle local) e cria `back/.env` (pede a senha do PostgreSQL) e `transmissor/.env`. Os modelos estão em `back/.env.example` e `transmissor/.env.example`; não envie os `.env` para repositórios.

## Executar uma aula

**1. Servidor de Sinalização/Streaming** (máquina do serviço; pode ser a mesma do professor numa demonstração):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

Ele atende em **http://localhost:8080** (API, cliente e HLS) e recebe o fluxo dos transmissores nas portas **UDP 9000–9009** (SRT).

**2. EduStream Transmissor** (computador do professor):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\transmissor.ps1
```

Ele abre **http://localhost:8090** no navegador. Para um servidor em outra máquina, use `-Server http://IP-DO-SERVIDOR:8080`.

**3. Fluxo de uso**

1. No EduStream (`http://localhost:8080`), clique em **Criar uma conta**, escolha **Sou professor** e cadastre-se. Crie a aula em **Nova aula**.
2. No Transmissor, entre com a mesma conta, escolha a aula, a **webcam** e o **microfone** (ou **Sinal de teste**, sem câmera) e clique em **Iniciar aula**. O estado passa de “Conectando” a **Ao vivo**.
3. Em outro navegador (ou janela anônima), crie uma conta de **aluno** e entre na aula. Use **Ativar som** para ouvir e participe do chat.
4. Ao terminar, clique em **Encerrar aula** no Transmissor.

Para a webcam real, feche programas que estejam usando a câmera e permita o acesso de aplicativos desktop à câmera/microfone nas configurações de privacidade do Windows. A captura só começa ao clicar em **Iniciar aula**.

## Rede

Na mesma rede, alunos usam `http://IP-DO-SERVIDOR:8080` e o transmissor usa esse mesmo endereço. No servidor, libere no Firewall do Windows a porta TCP 8080 e as portas UDP de ingestão (`SRT_PORT` a `SRT_PORT + SRT_PORTS - 1`). O Transmissor só aceita conexões do próprio computador (`127.0.0.1`). Não foi configurada publicação na Internet; acesso externo exige domínio, roteamento, HTTPS e TLS no transmissor.

## Parar e recompilar

`start.ps1 -Background` e `transmissor.ps1 -Background` executam sem janela, com logs em `back/runtime/` e `transmissor/runtime/`. Para parar ambos:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1
```

Se iniciou no terminal, use Ctrl+C. Pare os executáveis antes de recompilar. Há também `back/CMakeLists.txt` e `transmissor/CMakeLists.txt` para compilação via CMake com toolchain Windows adequado.

## Banco de dados

Usa a instância local do PostgreSQL, banco `postgres` e schema **`edustream`**. O servidor aplica `back/migrations/*.sql` em ordem a cada início; cria somente suas tabelas e índices e solicita `pgcrypto` se ainda não estiver instalado. O conteúdo de outros schemas não é alterado.

## Desenvolvimento

Com o servidor (e, se for o caso, o transmissor) rodando:

```powershell
cd front
npm ci
npm run dev
```

Abra `http://localhost:5173` (cliente) ou `http://localhost:5173/transmissor.html` (transmissor). O Vite encaminha `/api` e `/media` ao servidor e `/local` ao transmissor.

## Testes

```powershell
cd back; .\build\pipeline-smoke.exe
```

```powershell
python tests/integration.py
```

```powershell
cd front; npm run test:e2e
```

- `pipeline-smoke` executa as pipelines reais do transmissor e do servidor (SRT → HLS) sem banco; `--camera` usa a webcam e o microfone reais.
- `integration.py` (servidor rodando) cobre autenticação, validação, autorização, sinalização, ingestão SRT com uma pipeline de transmissor real, HLS protegido, presença, chat, queda do transmissor e a aplicação Transmissor controlando a aula.
- O E2E (Chrome) cobre o professor no Transmissor e na sala, o aluno reproduzindo e conversando, e o layout móvel.

Os testes usam fontes sintéticas e removem seus registros. Veja o que foi executado em [Validação](docs/VALIDACAO.md).

## Escopo

Inclui contas professor/aluno, painel, busca/filtros, salas, Transmissor com escolha de webcam/microfone, ingestão SRT, distribuição HLS, chat, presença e histórico. Várias aulas simultâneas (uma por transmissor, até 10 por servidor) e múltiplos espectadores por aula. Histórico não é gravação de vídeo. HLS tem atraso de alguns segundos. Captura pelo navegador e compartilhamento de tela não fazem parte desta versão.
