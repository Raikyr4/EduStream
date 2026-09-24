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

### F10 — Estúdio do professor e escolha de fonte — RF01, RF03, RF04, RF20

Somente o professor proprietário vê os controles do estúdio, enquanto a aula não estiver encerrada. Há duas opções:

| Fonte | Comportamento |
|---|---|
| **Vídeo e áudio de teste** | GStreamer gera bola em movimento e tom senoidal; não abre câmera/microfone. Opção inicial da interface |
| **Câmera + microfone do servidor** | Abre os dispositivos padrão do computador do backend. Depende de drivers, permissões do Windows e disponibilidade dos dispositivos |

Não existe pré-visualização local independente antes do início: o professor vê o mesmo HLS após a publicação. A interface impede troca de fonte durante a transmissão. Não há seleção de dispositivo por nome, controle de ganho, opção somente áudio/vídeo ou compartilhamento de tela.

### F11 — Iniciar transmissão — RF01, RF05, RF06, RF21

Ao clicar em **Iniciar transmissão**, a interface mostra espera e o backend verifica sessão, papel, propriedade, estado e disponibilidade da captura. O backend cria uma chave e uma pasta para aquela tentativa, inicia o GStreamer e espera a primeira playlist por até aproximadamente 20 segundos.

Com sucesso, a aula passa a **Ao vivo**. O servidor fornece playlist e segmentos autenticados; os alunos que já estiverem na sala detectam a mudança na próxima consulta. Uma segunda captura no mesmo servidor é rejeitada. O sistema não apresenta dois fluxos simultâneos nem mantém uma fila de espera.

### F12 — Assistir e controlar reprodução — RF08

Na aula ao vivo, o cliente carrega a playlist pelo hls.js ou pela capacidade HLS nativa. O vídeo usa controles do navegador, tentativa de autoplay, reprodução inline e inicia sem som. **Ativar som** remove o mute. Se autoplay for bloqueado, o usuário pode utilizar o controle de reprodução do vídeo.

Volume, pausa local e eventual tela cheia dependem dos controles nativos do navegador. Pausar o player não pausa a captura nem interrompe os demais espectadores. Há atraso de buffer entre o que ocorre no host do professor e o que o aluno recebe; não é videoconferência em tempo real estrito.

### F13 — Encerrar transmissão — RF02

O proprietário seleciona **Encerrar aula**. O backend termina o processo de captura, grava `ended` e horário de término e remove a presença daquela aula. Novas requisições de mídia deixam de ser autorizadas; buffers já carregados no navegador podem ainda conter alguns segundos, e a sala muda na próxima atualização.

O chat deixa de aceitar envio, mas suas últimas mensagens permanecem visíveis. A sala encerrada não pode ser reutilizada para uma nova transmissão. Fechar a aba do professor não equivale a encerrar a aula.

### F14 — Aguardar, tratar falhas e tentar novamente — RF21–RF23, RF27

- Aula pronta: player apresenta espera, sem captura iniciada.
- Aula encerrada: apresenta mensagem de encerramento.
- Aula com captura malsucedida: estado de falha e diagnóstico; proprietário pode corrigir a causa e tentar iniciar de novo.
- GStreamer ausente: aviso de configuração e rejeição do início.
- Outro professor transmitindo: conflito informado; nenhuma segunda pipeline é iniciada.
- Captura terminada inesperadamente: consulta de saúde/estado detecta e registra `failed`.
- Erro fatal de reprodução reportado pelo hls.js: botão **Reconectar** recria o player. Não reinicia a pipeline do professor.
- Falha de conexão com API: mensagem de erro e novas consultas nos intervalos normais; não há garantia de recuperação sem intervenção.

O fallback HLS nativo não tem o mesmo tratamento de erro fatal do hls.js. Algumas falhas anteriores à criação da pipeline rejeitam a operação sem mudar o estado da sala. Os detalhes por tentativa ficam em `back/runtime/<chave>/pipeline.log`.

## 4. Participação e conversa

### F15 — Presença — RF24

Ao abrir uma sala ao vivo, o cliente envia heartbeat imediatamente e a cada 15 segundos. O servidor registra um usuário uma vez por aula; entradas atualizadas nos últimos 35 segundos compõem o contador. O proprietário da aula é excluído.

Fechar a página interrompe os heartbeats, mas o participante pode continuar contado até expirar a janela e ocorrer nova consulta. Várias abas do mesmo usuário não somam espectadores adicionais. Outro professor assistindo pode ser contado. Não há lista nominal de participantes, relatório de frequência ou verificação de atenção/reprodução.

### F16 — Enviar e ler mensagens — RF25

Durante `live`, professor e alunos digitam no campo **Mensagem** e enviam pelo botão com ícone de envio ou pelo submit do formulário. A interface remove espaços das extremidades, impede envio vazio e desabilita o campo durante envio.

Cada mensagem mostra iniciais, nome do autor, indicação **PROF.** quando seu papel é professor e horário local formatado em pt-BR. O conteúdo é exibido como texto pelo React. A atualização ocorre a cada 4 segundos, e o próprio autor recarrega mensagens após enviar.

A consulta retorna as últimas 100 mensagens em ordem de ID crescente; a contagem visual representa o número carregado, não todo o histórico da aula. Não existem mensagens privadas, anexos, respostas encadeadas, edição, exclusão, moderação ou carregamento de mensagens mais antigas. A leitura exige sessão e continua disponível após o término.

## 5. Regras de campos e limites

**Unidades:** no backend C++, os comprimentos de strings são medidos por `std::string::size()`, isto é, bytes UTF-8. Os atributos HTML usam a contagem do navegador, que não é idêntica para acentos e outros caracteres multibyte. O servidor é a validação final. Esses limites não devem ser apresentados genericamente como um número uniforme de caracteres Unicode.

| Campo | Regra atual no backend |
|---|---|
| Nome | String obrigatória, 2–80 bytes |
| E-mail | String obrigatória, 3–200 bytes, sem espaços no padrão validado, com `@` e domínio contendo ponto; convertido para minúsculas; único |
| Senha | String obrigatória, 8–72 bytes; não há exigência de composição específica |
| Perfil | Somente `teacher` ou `student` |
| Título | String obrigatória, 3–120 bytes |
| Disciplina | String obrigatória, 2–60 bytes |
| Descrição | String opcional, vazia por padrão, até 2.000 bytes |
| Fonte | Somente `test` ou `camera` |
| Mensagem | String obrigatória, 1–1.000 bytes; banco também impõe `length(body)` entre 1 e 1.000 |
| ID em rota | Sequência de 1–18 dígitos, convertida para BIGINT na consulta |
| Chave de mídia | 64 dígitos hexadecimais minúsculos; corresponde à tentativa atual |
| Corpo HTTP | Limite configurado de 16.384 bytes |

A validação comum rejeita NUL e valores compostos somente de espaço, tabulação ou quebra de linha. Descrição usa validação própria e não passa por todas essas verificações. Não há normalização geral de espaços em nome, título ou disciplina; no chat, o trim é feito pela interface.

## 6. Matriz de ações por perfil

| Ação | Visitante | Aluno | Professor não proprietário | Professor proprietário |
|---|---|---|---|---|
| Cadastro/login | Sim | Pode abrir nova sessão | Pode abrir nova sessão | Pode abrir nova sessão |
| Catálogo e detalhes | Não | Sim | Sim | Sim |
| Criar sala | Não | Não | Sim, tornando-se proprietário da nova sala | Sim |
| Iniciar/encerrar a sala consultada | Não | Não | Não | Sim, conforme estado |
| Assistir à mídia | Não | Se `live` | Se `live` | Se `live` |
| Ler últimas mensagens | Não | Sim | Sim | Sim |
| Enviar mensagem | Não | Se `live` | Se `live` | Se `live` |
| Contar como participante | Não | Se heartbeat recente | Se heartbeat recente | Não |
| Compartilhar URL pela interface | Não | Sim | Sim | Sim |
| Minhas aulas | Não | Não | Sim, suas próprias salas | Sim |
| Consultar histórico | Não | Sim | Sim | Sim |

O endpoint de saúde não exige autenticação. As permissões críticas são verificadas no backend, além de os controles serem ocultados na interface.

## 7. Fluxos de uso completos

### CU01 — Professor prepara e transmite uma aula

**Precondições:** backend/banco funcionando; GStreamer disponível; conta de professor.

1. Entrar e criar sala com título e disciplina.
2. Selecionar fonte de teste ou dispositivos do servidor.
3. Iniciar e aguardar preparação.
4. Compartilhar endereço acessível aos alunos.
5. Acompanhar a reprodução, as mensagens e o indicador de presença.
6. Encerrar explicitamente.

**Pós-condição:** sala encerrada no histórico, sem captura ativa e sem novos envios no chat. Em falha, consultar aviso/log e corrigir dispositivos/configuração antes de tentar novamente.

### CU02 — Aluno acessa uma aula

**Precondições:** conta de aluno, servidor acessível e sala existente.

1. Entrar e selecionar uma aula ou abrir o endereço recebido.
2. Se estiver pronta, aguardar início; se ao vivo, acompanhar o player.
3. Ativar som e utilizar controles de reprodução.
4. Enviar dúvidas enquanto a transmissão estiver ativa.
5. Ao término, consultar informações/mensagens ou voltar ao catálogo.

**Pós-condição:** nenhuma alteração de controle sobre a aula; presença expira após parar de enviar heartbeats. Aula inexistente ou sessão vencida exige corrigir endereço ou autenticação.

### CU03 — Demonstrar sem webcam

**Precondições:** ambiente local e duas sessões de navegador independentes.

1. Na primeira sessão, cadastrar professor e criar sala.
2. Iniciar com **Vídeo e áudio de teste**.
3. Na outra sessão, cadastrar aluno e abrir a sala.
4. Confirmar imagem em movimento, ativar som e trocar mensagem.
5. Encerrar pelo professor.

**Resultado:** o caminho GStreamer → C++/HTTP → navegador é exercitado com mídia gerada, sem simular as respostas da API.

## 8. Dados persistidos

Schema: `edustream`. Todos os identificadores de entidade são BIGINT gerados pelo banco; timestamps usam fuso (`TIMESTAMPTZ`). A serialização do adaptador de banco devolve valores não nulos como strings, inclusive contadores/IDs e timestamps; valores nulos permanecem `null`.

| Tabela | Campos principais e finalidade |
|---|---|
| `users` | `id`, `name`, `email` único, `password_hash`, `role`, `created_at`; identifica conta e papel |
| `sessions` | `token_hash` como chave, `user_id`, `expires_at`; autenticação revogável sem armazenar token bruto |
| `lessons` | `id`, `teacher_id`, `title`, `subject`, `description`, `status`, `source`, `stream_key`, `created_at`, `started_at`, `ended_at`, `error`; metadados e última tentativa de transmissão |
| `attendance` | Chave composta `lesson_id`/`user_id`, `last_seen`; último heartbeat por usuário/aula |
| `messages` | `id`, `lesson_id`, `user_id`, `body`, `created_at`; conversa textual |

Relacionamentos: um usuário pode ter várias sessões, aulas e mensagens; uma aula tem várias mensagens e registros de presença; cada aula pertence a um professor. O papel do proprietário é verificado pela aplicação. O esquema não contém tabela de turma, matrícula, gravação ou tentativa histórica de transmissão.

`stream_key`, fonte e erro representam a tentativa mais recente conforme o caminho de atualização; não constituem trilha de auditoria. Os limites detalhados dos campos da interface não são todos reproduzidos como CHECKs de banco, portanto acesso SQL direto pode contornar parte da validação da aplicação.

## 9. Operação e configurações

| Recurso | Funcionalidade operacional |
|---|---|
| `scripts/setup.ps1` | Prepara compilador/runtime em `.tools` e solicita senha se não houver `.env` |
| `scripts/build.ps1` | Compila C++ e frontend; o servidor deve estar parado antes de substituir executável |
| `scripts/start.ps1` | Executa em terminal ou, com `-Background`, sem janela e com arquivos de log/PID |
| `scripts/stop.ps1` | Encerra o processo identificado pelo PID do modo background após verificar seu caminho |
| `/api/health` | Diagnóstico básico; existência de GStreamer não garante plugins/dispositivos funcionais |
| `back/runtime/server*.log` | Saída/erros do servidor iniciado em background |
| `back/runtime/<chave>/pipeline.log` | Diagnóstico da pipeline daquela tentativa |

| Variável | Efeito |
|---|---|
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Conexão PostgreSQL; senha mantida apenas em ambiente/configuração local |
| `HOST`, `PORT` | Endereço de escuta e porta; padrões `0.0.0.0`/`8080` |
| `GSTREAMER_BIN` | Pasta que contém o executável GStreamer |
| `COOKIE_SECURE` | Quando exatamente `true`, acrescenta Secure ao cookie de login; requer HTTPS na implantação |
| `POSTGRES_HOME` | Variável de ambiente usada pelos scripts para localizar headers, bibliotecas e DLLs do PostgreSQL |

Variáveis de ambiente já definidas prevalecem sobre `back/.env`. O carregador desse arquivo é simples: usa linhas `CHAVE=valor`, sem interpolação ou remoção de aspas. Os caminhos relativos dependem de executar o backend com diretório de trabalho `back`, como fazem os scripts. Mensagens de URL dos scripts usam a porta padrão mesmo se a porta tiver sido personalizada.

Para rede local, o operador deve fornecer IP acessível e liberar a comunicação necessária. Para Internet, são necessárias decisões adicionais de domínio/roteamento, HTTPS, privilégio de banco e controle de cadastro; não existe botão de publicação.
