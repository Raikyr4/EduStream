# Catálogo de funcionalidades e manual de uso

Referência: [requisitos](REQUISITOS.md). Todas as funcionalidades abaixo descrevem o código entregue, incluindo restrições. Captura física, rede externa e demais pontos sem validação estão identificados em [Validação](VALIDACAO.md).

## 1. Acesso, cadastro e sessão

### F01 — Criar conta — RF15

Na tela inicial, selecione **Criar uma conta**. Escolha **Sou professor** ou **Sou aluno**, informe nome, e-mail e senha e confirme em **Criar minha conta**. O cadastro bem-sucedido autentica o usuário e abre seu painel.

O e-mail é normalizado para minúsculas e não pode se repetir. Há validação de formato, mas não envio de confirmação. O usuário escolhe o próprio papel; não existe aprovação institucional. Erros aparecem no formulário, que bloqueia nova submissão enquanto a solicitação está em andamento.

### F02 — Entrar e recuperar sessão — RF16, RF17

Informe e-mail e senha na tela de login. O servidor valida as credenciais e cria uma sessão de 12 horas. Ao recarregar a aplicação, ela consulta `/api/auth/me` para reconhecer o usuário. Uma URL de sala no hash é preservada para abrir a sala após autenticação.

Credenciais inválidas geram mensagem genérica. Não há “esqueci minha senha”, troca de perfil, edição de conta ou alteração de senha. A sessão não se renova apenas pelo uso; a consulta periódica ao catálogo também faz a interface retornar ao login ao receber 401.

### F03 — Sair — RF18

O botão com ícone de saída encerra a sessão corrente e retorna ao login. Outras sessões do mesmo usuário não são revogadas. Sair da conta **não encerra uma transmissão em andamento**: o professor deve usar o controle de encerramento antes, ou entrar novamente para controlá-la.

## 2. Painel e organização de aulas

### F04 — Visão geral — RF11, RF13, RF27

O painel apresenta saudação, perfil, indicação de conexão com o servidor, acesso ao catálogo e contadores. Para professor, exibe o total de suas aulas e um botão **Nova aula**; para aluno, exibe a quantidade de aulas disponíveis nos estados `ready`/`live`. O total de aulas ao vivo considera o catálogo carregado.

Os dados e a saúde do servidor são consultados a cada 5 segundos. Os contadores não são históricos de acesso, estatísticas de audiência ou totais garantidos do banco: são calculados sobre os até 200 registros retornados pela API. O aviso de GStreamer ausente é independente da indicação de conexão do sistema.

### F05 — Catálogo, busca e filtros — RF11, RF12

Cada cartão mostra estado, disciplina, título, descrição abreviada, nome/iniciais do professor e data de criação; se ao vivo, mostra também a contagem de presença. Clicar abre a sala.

A busca combina título, disciplina e nome do professor, sem diferenciar maiúsculas/minúsculas. É executada no navegador sobre os dados já carregados; não remove acentos da comparação. Os filtros são **Todas as aulas**, **Ao vivo agora**, **Prontas para começar** e **Encerradas**. Falhas aparecem na visão geral, mas não têm botão de filtro específico. Um estado vazio orienta criar a primeira aula ou alterar a busca.

### F06 — Minhas aulas — RF13

Disponível para professores. Restringe os cartões às aulas do professor conectado e mantém busca/filtros. Não é uma pasta privada: outros usuários autenticados continuam podendo consultar essas salas pela visão geral.

### F07 — Histórico — RF14

Lista aulas no estado `ended`. Abrir uma delas apresenta título, disciplina, descrição, professor, data de criação, últimas mensagens e a tela de encerramento no lugar do vídeo. O histórico é da plataforma, não apenas do usuário conectado, e não inclui automaticamente aulas `failed`.

Não há arquivo de vídeo para rever, baixar ou exportar. Os segmentos que ficaram no disco são resíduos temporários/diagnósticos, sem acesso de replay na aplicação.

### F08 — Criar sala — RF10

Professor seleciona **Nova aula** ou um dos atalhos de criação, preenche título e disciplina e, opcionalmente, descrição. **Criar sala de aula** persiste o registro em `ready` e abre a sala; **Cancelar**, o botão de fechar ou clicar no fundo do modal fecha o formulário quando ele não está enviando.

Criar a sala não abre a câmera nem inicia captura. Não há agendamento por data, upload de capa, edição ou exclusão pela interface/API. O ID é numérico e aparece na sala com preenchimento visual por zeros.

## 3. Sala e transmissão

### F09 — Consultar sala e compartilhar — RF07, RF19

A sala mostra título, estado, professor, disciplina, descrição, data, presença, player e conversa. Há retorno ao catálogo e **Compartilhar aula**, que copia a URL atual e mostra confirmação por aproximadamente 2,5 segundos. Sem permissão de clipboard, o aviso orienta copiar a barra de endereços.

O compartilhamento não envia mensagens e não cria convite público ou matrícula. O destinatário precisa se autenticar. Para outro computador, o endereço deve conter o IP/nome acessível do servidor, não `localhost`. A disponibilidade do botão de copiar depende das permissões e do contexto seguro aceito pelo navegador.

### F10 — Vincular o EduStream Transmissor e escolher fonte e dispositivos — RF01, RF03, RF04, RF20, RF28

O professor executa o **EduStream Transmissor** no próprio computador (`scripts/transmissor.ps1`), que abre a página local `http://localhost:8090`. O endereço do servidor vem de `EDUSTREAM_SERVER` (ou `-Server https://…`).

1. **Vincular o computador:** na página local, **Gerar código de vinculação** mostra um código de 10 caracteres, válido por 10 minutos. Na sala do portal, o professor clica **Vincular transmissor**, digita o código e confirma em **Vincular computador**. O computador passa a aparecer no estúdio como “Transmissor conectado”. O vínculo fica guardado no computador (credencial cifrada com a conta do Windows) e vale para as próximas aulas.
2. **Escolher no estúdio da sala** o computador vinculado e a fonte:

| Fonte | Comportamento |
|---|---|
| **Webcam e microfone** (padrão) | Captura a webcam (`mfvideosrc`) e o microfone (`wasapi2src`) do computador do Transmissor. A lista, informada pelo Transmissor, vem do `gst-device-monitor`; “padrão do sistema” usa os dispositivos padrão do Windows. Depende de drivers e da permissão de acesso de aplicativos desktop à câmera/microfone |
| **Sinal de teste** | GStreamer gera bola em movimento e tom senoidal; não abre câmera/microfone. Para demonstração e testes |

3. **Iniciar:** botão **Iniciar transmissão** no estúdio.

O computador aparece offline se não consultar o servidor por mais de 12 s; nesse caso o estúdio orienta abrir o Transmissor nele. O vínculo pode ser removido no portal (**Remover vínculo**) ou na página local (**Trocar conta vinculada**). A página local também aceita login direto de professor e início pela própria página, caminho usado em testes de integração. Não existe pré-visualização local antes do início: o professor confere a imagem pela sala após a publicação. Fonte e dispositivos não mudam durante a transmissão. Não há controle de ganho, opção somente áudio/vídeo ou compartilhamento de tela.

### F11 — Iniciar transmissão — RF01, RF05, RF06, RF21

Ao clicar em **Iniciar transmissão**, o portal registra um comando para o computador escolhido (expira em 20 s). O Transmissor, que consulta o servidor a cada 1 s, recebe o comando e envia a sinalização `start` com a sua credencial de dispositivo. O servidor verifica vínculo, propriedade e estado; abre uma ingestão SRT numa porta livre, gera senha e chave novas e marca a aula **Conectando transmissor** (`starting`). O Transmissor então inicia a pipeline local (H.264 + AAC → MPEG-TS) e envia o fluxo por SRT.

Quando a primeira playlist HLS é gravada, o servidor marca **Ao vivo**; o estúdio mostra o estado e o botão **Encerrar transmissão**, e o player da sala começa a tocar. Os alunos que já estiverem na sala detectam a mudança na próxima consulta. Vários professores podem transmitir ao mesmo tempo, cada um do seu computador, até o limite de ingestões do servidor (padrão 10).

### F12 — Assistir e controlar reprodução — RF08

Na aula ao vivo, o cliente carrega a playlist pelo hls.js ou pela capacidade HLS nativa. O vídeo usa controles do navegador, tentativa de autoplay, reprodução inline e inicia sem som. **Ativar som** remove o mute. Se autoplay for bloqueado, o usuário pode utilizar o controle de reprodução do vídeo.

Volume, pausa local e eventual tela cheia dependem dos controles nativos do navegador. Pausar o player não pausa a captura nem interrompe os demais espectadores. Há atraso de buffer entre o que ocorre no host do professor e o que o aluno recebe; não é videoconferência em tempo real estrito.

### F13 — Encerrar transmissão — RF02

O professor clica **Encerrar transmissão** no estúdio. O Transmissor recebe o comando, para a pipeline e sinaliza `stop`; o servidor grava `ended` e o horário de término, fecha a ingestão e remove a presença daquela aula. Novas requisições de mídia deixam de ser autorizadas; buffers já carregados no navegador podem ainda conter alguns segundos, e a sala muda na próxima atualização. Se o Transmissor estiver offline, a página local oferece **Parar captura neste computador**.

O chat deixa de aceitar envio, mas suas últimas mensagens permanecem visíveis. A sala encerrada não pode ser reutilizada. Fechar apenas a página do Transmissor não encerra a aula; fechar o executável interrompe o fluxo, e o servidor marca a aula como interrompida.

### F14 — Aguardar, tratar falhas e tentar novamente — RF21–RF23, RF27

- Aula pronta: player apresenta espera.
- Aula conectando: player informa que a aula está começando.
- Aula encerrada: apresenta mensagem de encerramento.
- Pipeline local falhou (câmera ocupada, permissão negada, plugin ausente): o Transmissor informa o erro do GStreamer ao estúdio e mostra o caminho do log; **Iniciar transmissão** tenta de novo.
- Mídia não chegou ao servidor em 30 s (rede/firewall UDP) ou o fluxo parou por 10 s (transmissor fechado, queda de rede): o servidor marca `failed`; o Transmissor e a sala mostram o motivo; o professor pode tentar de novo.
- GStreamer ausente no servidor ou no transmissor: aviso de configuração e rejeição do início.
- Limite de aulas simultâneas: início rejeitado com mensagem.
- Erro fatal de reprodução reportado pelo hls.js: botão **Reconectar** recria o player. Não reinicia a pipeline do professor.
- Falha de conexão com API: mensagem de erro e novas consultas nos intervalos normais.

## 6. Matriz de ações por perfil

| Ação | Visitante | Aluno | Professor não proprietário | Professor proprietário |
|---|---|---|---|---|
| Cadastro/login | Sim | Pode abrir nova sessão | Pode abrir nova sessão | Pode abrir nova sessão |
| Catálogo e detalhes | Não | Sim | Sim | Sim |
| Criar sala | Não | Não | Sim, tornando-se proprietário da nova sala | Sim |
| Iniciar/encerrar a aula (estúdio + Transmissor vinculado) | Não | Não | Não | Sim, conforme estado |
| Assistir à mídia | Não | Se `live` | Se `live` | Se `live` |
| Ler últimas mensagens | Não | Sim | Sim | Sim |
| Enviar mensagem | Não | Se `live` | Se `live` | Se `live` |
| Vincular/remover Transmissor | Não | Não | Sim, na própria conta | Sim |
| Contar como participante | Não | Se heartbeat recente | Se heartbeat recente | Não |
| Compartilhar URL pela interface | Não | Sim | Sim | Sim |
| Minhas aulas | Não | Não | Sim, suas próprias salas | Sim |
| Consultar histórico | Não | Sim | Sim | Sim |

O endpoint de saúde não exige autenticação. As permissões críticas são verificadas no servidor; o Transmissor só aceita contas de professor.

## 7. Fluxos de uso completos

### CU01 — Professor prepara e transmite uma aula

**Precondições:** servidor e banco funcionando; EduStream Transmissor e GStreamer no computador do professor; conta de professor; porta UDP de ingestão acessível.

1. Entrar no EduStream e criar a sala com título e disciplina.
2. Abrir o EduStream Transmissor no computador com webcam e, se ainda não estiver vinculado, gerar o código e confirmá-lo em **Vincular transmissor** na sala.
3. No estúdio, escolher o computador, a webcam e o microfone (ou o sinal de teste).
4. Clicar **Iniciar transmissão** e aguardar “Ao vivo”.
5. Compartilhar o endereço da sala; acompanhar reprodução, mensagens e presença pela sala.
6. Clicar **Encerrar transmissão**.

**Pós-condição:** sala encerrada no histórico, sem captura nem ingestão ativas e sem novos envios no chat. Em falha, consultar a mensagem/log, corrigir dispositivos, rede ou configuração e tentar novamente.

### CU02 — Aluno acessa uma aula

**Precondições:** conta de aluno, servidor acessível e sala existente.

1. Entrar e selecionar uma aula ou abrir o endereço recebido.
2. Se estiver pronta, aguardar início; se ao vivo, acompanhar o player.
3. Ativar som e utilizar controles de reprodução.
4. Enviar dúvidas enquanto a transmissão estiver ativa.
5. Ao término, consultar informações/mensagens ou voltar ao catálogo.

**Pós-condição:** nenhuma alteração de controle sobre a aula; presença expira após parar de enviar heartbeats. Aula inexistente ou sessão vencida exige corrigir endereço ou autenticação.

### CU03 — Demonstrar sem webcam

**Precondições:** servidor e Transmissor executando; duas sessões de navegador independentes.

1. Na primeira sessão, cadastrar professor e criar sala.
2. Vincular o Transmissor pelo código, escolher **Sinal de teste** no estúdio e clicar **Iniciar transmissão**.
3. Na outra sessão, cadastrar aluno e abrir a sala.
4. Confirmar imagem em movimento, ativar som e trocar mensagem.
5. Encerrar pelo estúdio.

**Resultado:** o caminho portal → Transmissor → GStreamer → SRT → servidor → HLS → navegador é exercitado com mídia gerada, sem simular respostas da API.

## 8. Dados persistidos

Schema: `edustream`. Todos os identificadores de entidade são BIGINT gerados pelo banco; timestamps usam fuso (`TIMESTAMPTZ`). A serialização do adaptador de banco devolve valores não nulos como strings, inclusive contadores/IDs e timestamps; valores nulos permanecem `null`.

| Tabela | Campos principais e finalidade |
|---|---|
| `users` | `id`, `name`, `email` único, `password_hash`, `role`, `created_at`; identifica conta e papel |
| `sessions` | `token_hash` como chave, `user_id`, `expires_at`; autenticação revogável sem armazenar token bruto |
| `lessons` | `id`, `teacher_id`, `title`, `subject`, `description`, `status` (`ready`, `starting`, `live`, `ended`, `failed`), `source`, `stream_key`, `created_at`, `started_at`, `ended_at`, `error`; metadados e última tentativa de transmissão |
| `attendance` | Chave composta `lesson_id`/`user_id`, `last_seen`; último heartbeat por usuário/aula |
| `messages` | `id`, `lesson_id`, `user_id`, `body`, `created_at`; conversa textual |
| `transmitters` | `id`, `teacher_id` (nulo até o vínculo), `token_hash` único, `pairing_code` e `pairing_expires_at`, `name`, `last_seen`, `report` (estado e dispositivos informados), `command` e `command_expires_at`; computadores vinculados e o comando pendente de cada um |

Relacionamentos: um usuário pode ter várias sessões, aulas, mensagens e computadores transmissores; uma aula tem várias mensagens e registros de presença; cada aula pertence a um professor. O papel do proprietário é verificado pela aplicação. O esquema não contém tabela de turma, matrícula, gravação ou tentativa histórica de transmissão.

`stream_key`, fonte e erro representam a tentativa mais recente conforme o caminho de atualização; não constituem trilha de auditoria. Os limites detalhados dos campos da interface não são todos reproduzidos como CHECKs de banco, portanto acesso SQL direto pode contornar parte da validação da aplicação.

## 9. Operação e configurações

| Recurso | Funcionalidade operacional |
|---|---|
| `scripts/setup.ps1` | Prepara o compilador em `.tools`, reutiliza ou instala o GStreamer, cria `back/.env` (pede a senha do banco) e `transmissor/.env` |
| `scripts/build.ps1` | Compila servidor, transmissor, teste de pipeline e frontend; pare os executáveis antes de substituí-los |
| `scripts/start.ps1` | Executa o servidor em terminal ou, com `-Background`, sem janela e com arquivos de log/PID |
| `scripts/transmissor.ps1` | Executa o Transmissor no computador do professor (`-Server http://IP:8080` define o servidor; `-Background` sem janela) |
| `scripts/stop.ps1` | Encerra servidor e/ou transmissor iniciados com `-Background`, após verificar o caminho do executável |
| `/api/health` | Diagnóstico do servidor; existência de GStreamer não garante plugins funcionais |
| `back/runtime/server*.log` | Saída/erros do servidor iniciado em background |
| `back/runtime/<chave>/ingest.log` | Diagnóstico da ingestão SRT → HLS daquela tentativa |
| `transmissor/runtime/captura-aula<id>-<hora>.log` | Diagnóstico da pipeline de captura no computador do professor |

| Variável | Efeito |
|---|---|
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Servidor: conexão PostgreSQL; senha mantida apenas em configuração local |
| `HOST`, `PORT` | Servidor: endereço de escuta HTTP; padrões `0.0.0.0`/`8080` |
| `SRT_PORT`, `SRT_PORTS`, `SRT_LATENCY` | Servidor: primeira porta UDP de ingestão (9000), quantidade de portas/aulas simultâneas (10) e latência SRT em ms (200) |
| `INGEST_CONNECT_TIMEOUT`, `INGEST_STALE_TIMEOUT` | Servidor: segundos para a mídia chegar (30) e para considerar o fluxo parado (10) |
| `GSTREAMER_BIN` | Servidor e transmissor: pasta do `gst-launch-1.0.exe`; vazio ou inválido = detecção da instalação padrão |
| `COOKIE_SECURE` | Servidor: quando exatamente `true`, acrescenta Secure ao cookie; requer HTTPS |
| `EDUSTREAM_SERVER` | Transmissor: endereço padrão do servidor exibido no login |
| `TRANSMITTER_PORT`, `TRANSMITTER_OPEN_BROWSER` | Transmissor: porta local (8090) e abertura automática do navegador |
| `POSTGRES_HOME` | Scripts: localização de headers, bibliotecas e DLLs do PostgreSQL |

Variáveis de ambiente já definidas prevalecem sobre `back/.env` e `transmissor/.env`. O carregador desse arquivo é simples: usa linhas `CHAVE=valor`, sem interpolação ou remoção de aspas. Os caminhos relativos dependem de executar o servidor em `back/` e o transmissor em `transmissor/`, como fazem os scripts. Mensagens de URL dos scripts usam a porta padrão mesmo se a porta tiver sido personalizada.

Para rede local, o operador deve fornecer IP acessível e liberar no servidor a porta TCP 8080 e as portas UDP de ingestão SRT. Para Internet, são necessárias decisões adicionais de domínio/roteamento, HTTPS, privilégio de banco e controle de cadastro; não existe botão de publicação.
