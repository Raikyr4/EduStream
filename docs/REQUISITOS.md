# Especificação de requisitos — EduStream

Leia a [convenção de origem](ESPECIFICACAO.md) antes de interpretar as tabelas. Os critérios abaixo definem comportamentos observáveis; não significam que todos tenham sido testados. A evidência existente está na [matriz de rastreabilidade](RASTREABILIDADE.md).

## 1. Fontes do levantamento

### 1.1 Elementos diretamente observados na imagem

| Fonte | Elemento ou relação do diagrama | Interpretação permitida |
|---|---|---|
| D01 | Ator “Professor” | Há um usuário responsável por transmitir a aula |
| D02 | Seta “Inicia/encerra aula” para “Aplicação EduStream Transmissor” | O professor deve controlar início e término |
| D03 | Fronteira “Computador do Professor” | Captura e controle do transmissor ocorrem no lado do professor |
| D04 | “Captura de Áudio Microfone” → “Áudio” | A fonte de áudio é um microfone |
| D05 | “Captura de Vídeo Webcam” → “Vídeo” | A fonte de vídeo é uma webcam |
| D06 | “Pipeline GStreamer” | O processamento multimídia usa GStreamer |
| D07 | Seta “Controla pipeline” | O transmissor controla a pipeline de mídia |
| D08 | “Fluxo multimídia” → “Serviço de Streaming” | A mídia processada alimenta um serviço de distribuição |
| D09 | “Servidor de Sinalização/Streaming” | Existe uma responsabilidade de controle/distribuição do fluxo |
| D10 | “Transmissão” → “Rede / Internet” → “Fluxo da aula” | A mídia chega ao destino através da rede |
| D11 | Ator “Aluno” e seta “Acessa aula” | O aluno pode acessar uma aula |
| D12 | “Computador do Aluno” e “Cliente EduStream” | Existe uma aplicação cliente do lado do aluno |
| D13 | “Reproduz mídia” → “Reprodutor Áudio/Vídeo” | O cliente apresenta o áudio e o vídeo recebidos |

### 1.2 Restrições recebidas em texto

| Fonte | Instrução | Tratamento |
|---|---|---|
| U01 | Usar C++ | Backend C++17 |
| U02 | Frontend pode ser React | React foi adotado; era uma opção autorizada, não uma exigência da imagem |
| U03 | Monólito modular, pastas separadas de frontend e backend | `front/` e `back/`; o servidor C++ é um monólito modular. A captura fica em `transmissor/`, porque o diagrama a coloca no computador do professor |
| U04 | Se houver banco, usar o PostgreSQL instalado e poder criar um schema | Persistência no banco local, schema `edustream`; credencial somente em configuração local |

## 2. Atores e permissões

| Ator | Responsabilidades e permissões |
|---|---|
| Visitante | Abrir login/cadastro; criar conta ou autenticar-se. Não consulta aulas nem mídia sem sessão |
| Professor proprietário | Criar salas e iniciar/encerrar suas próprias aulas; acompanhar player, chat e presença |
| Professor não proprietário | Consultar outras aulas, assistir e participar do chat; não controla a captura delas |
| Aluno | Consultar aulas, assistir, compartilhar o endereço e conversar durante a transmissão |
| Operador local | Configurar ambiente, iniciar/parar executável e consultar logs por arquivos; não há painel administrativo |

Somente professor e aluno aparecem na imagem. Visitante e operador são papéis necessários à implementação escolhida. Não há administrador de plataforma, aprovação de cadastro ou gestão de matrículas.

## 3. Requisitos funcionais

### 3.1 Fluxo principal derivado da imagem

| ID | Origem | Especificação e precondições | Critério de aceitação |
|---|---|---|---|
| RF01 | D01, D02, D07 + A | O professor deve iniciar a aula de uma sala sua, previamente criada e não encerrada, comandando a Aplicação EduStream Transmissor que executa no seu computador | No estúdio da sala, “Iniciar transmissão” registra um comando para o computador vinculado escolhido; o Transmissor, que consulta o servidor a cada 1 s, sinaliza `start`, recebe porta/senha e inicia a pipeline local; a aula passa a `starting` e, quando a mídia chega, a `live`. A página local do Transmissor também permite iniciar após login de professor |
| RF02 | D02, D07 + A | O professor deve encerrar a aula pelo portal, que comanda o Transmissor | “Encerrar transmissão” envia o comando `stop`; o Transmissor para a pipeline e sinaliza `stop`; a aula passa a `ended`, a ingestão termina, a presença é removida e novas solicitações de mídia recebem 404. A página local oferece “Parar captura neste computador” como parada de emergência |
| RF03 | D03, D05 + A | O transmissor deve capturar vídeo da webcam do computador do professor (`mfvideosrc`), escolhida na lista de dispositivos ou a padrão do sistema | Fonte “Webcam e microfone” produz vídeo da câmera. A lista de webcams foi verificada; a imagem da câmera física não foi validada automaticamente |
| RF04 | D03, D04 + A | O transmissor deve capturar áudio do microfone do computador do professor (`wasapi2src`), escolhido na lista ou o padrão | A mesma fonte inclui o áudio do microfone; dispositivos *loopback* (alto-falantes) não são listados. Áudio físico pendente de validação |
| RF05 | D06, D08 + I | A pipeline GStreamer do transmissor deve codificar áudio/vídeo e enviar o fluxo multimídia ao serviço de streaming | H.264 + AAC multiplexados em MPEG-TS, enviados por SRT criptografado ao servidor; o servidor gera playlist e segmentos HLS sem recodificar |
| RF06 | D08–D10 + A | O servidor de sinalização/streaming deve receber o fluxo e disponibilizá-lo pela rede; nesta versão, ingestão SRT e distribuição HLS sobre HTTP com sessão autenticada | Um cliente autenticado obtém playlist e segmentos da aula `live`; sessão ausente e chave inválida não permitem acesso; só o transmissor com a senha da tentativa publica mídia |
| RF07 | D11, D12 + A | O aluno deve acessar uma sala pelo catálogo ou endereço da aula, após autenticação | Abrir o cartão ou `/#/aula/:id` apresenta a sala correspondente; aula inexistente apresenta erro |
| RF08 | D13 + I/A | O cliente deve reproduzir áudio e vídeo da aula ativa | Em navegador compatível, o vídeo avança no player; o usuário pode ativar som e usar controles nativos. Sem transmissão, aparece tela de espera, de “começando”, de interrupção ou de encerramento |

### 3.2 Funcionalidades inferidas ou acrescentadas

| ID | Origem | Especificação | Critério de aceitação |
|---|---|---|---|
| RF09 | I de D01/D11 + A | Distinguir professor/aluno e restringir o controle ao professor proprietário | Aluno não cria aula; outro professor não inicia/encerra aula alheia; a API rejeita com 403 |
| RF10 | A | Professor cria uma sala com título, disciplina e descrição opcional | Dados válidos geram ID e estado `ready`; a sala abre na interface. Campos inválidos não criam a aula |
| RF11 | I de D11 + A | Listar aulas e consultar seus detalhes | Catálogo retorna até 200 registros, com aulas ao vivo primeiro, prontas em seguida e demais depois; dentro de cada grupo, as mais recentemente criadas vêm primeiro |
| RF12 | A | Buscar por título, disciplina ou professor e filtrar por estado | Digitação filtra os registros carregados sem diferenciar maiúsculas; filtros são todas, ao vivo, prontas e encerradas |
| RF13 | A | Professor consulta “Minhas aulas” e indicadores do painel | Lista pessoal contém apenas aulas cujo `teacher_id` corresponde à sessão; contadores refletem os registros carregados |
| RF14 | A | Disponibilizar histórico de aulas encerradas | Histórico mostra salas `ended`, seus metadados e últimas mensagens; não oferece reprodução de gravação |
| RF15 | A | Permitir cadastro com nome, e-mail, senha e perfil escolhido pelo próprio usuário | Conta válida é persistida e recebe sessão; e-mail já usado resulta em 409; não há validação de e-mail por envio de mensagem |
| RF16 | A | Autenticar por e-mail e senha | Credenciais corretas abrem o painel; inválidas retornam 401 sem informar qual credencial errou |
| RF17 | A | Reconhecer sessão existente e exigir nova autenticação após expiração | Recarregar página com sessão válida mantém o usuário; token ausente, inválido ou vencido recebe 401 |
| RF18 | A | Permitir sair da conta | Logout remove a sessão do banco e expira o cookie; a mesma sessão deixa de acessar rotas protegidas |
| RF19 | A | Compartilhar endereço da aula | Botão tenta copiar URL atual e confirma a cópia; se o navegador impedir, orienta copiar pela barra de endereços |
| RF20 | A | Oferecer mídia sintética no transmissor para demonstração e testes sem dispositivos físicos | Fonte “Sinal de teste” gera bola em movimento e tom de áudio, usando a mesma cadeia de codificação, ingestão e distribuição |
| RF21 | I + A | Informar indisponibilidade, conflito ou falha de inicialização | Fonte inválida recebe 400; aula `live`/`ended` recebe 409; GStreamer ausente, porta de ingestão indisponível ou limite de aulas simultâneas recebe 503; falha da pipeline local aparece no Transmissor com o erro do GStreamer |
| RF22 | I + A | Reconciliar transmissão interrompida com o estado persistido | O monitor do servidor marca `failed` quando a ingestão termina, quando nenhuma mídia chega em 30 s ou quando o fluxo para por 10 s; ao iniciar o servidor, aulas `starting`/`live` remanescentes tornam-se `failed`; o Transmissor reflete o estado e para sua pipeline |
| RF23 | I + A | Oferecer recuperação manual quando possível | No estúdio, “Iniciar transmissão” volta a ficar disponível e reinicia uma aula `failed`; em erro fatal reportado pelo hls.js, o aluno dispõe de “Reconectar”, que recria o player |
| RF24 | A | Calcular participantes ativos por sinal periódico da sala | Usuário autenticado não proprietário sinaliza presença; repetição do mesmo usuário não duplica a contagem; registros sem atualização há 35 segundos deixam de contar |
| RF25 | A | Permitir chat textual durante a aula e consulta das mensagens | Texto válido em aula `live` é persistido com autor/data e aparece nas consultas; enviar fora de `live` recebe 409; leitura retorna as últimas 100 mensagens em ordem cronológica por ID |
| RF26 | A | Expor diagnóstico básico do servidor e do transmissor | `/api/health` informa banco, GStreamer do servidor, protocolos (SRT/HLS), aulas com ingestão ativa e capacidade; `/local/state` informa GStreamer, fase e log da captura no transmissor |
| RF28 | I de D02/D03 + A | Vincular o Transmissor de um computador à conta do professor, para que o portal o comande | A página local gera um código de 10 caracteres válido por 10 min; o professor o confirma em “Vincular transmissor” e o computador passa a aparecer no estúdio, online se consultou o servidor nos últimos 12 s. Código vencido ou já usado é rejeitado. Comandos pendentes expiram em 20 s e só um fica pendente por computador. O vínculo pode ser removido pelo portal (“Remover vínculo”) ou pelo aplicativo (“Trocar conta vinculada”) |
| RF27 | I + A | Apresentar feedback de ações, carregamento e conexão | Formulários indicam espera e erros; ações em execução têm controles desabilitados; consultas periódicas renovam estados e mostram falha de comunicação |

## 4. Requisitos não funcionais e restrições

A imagem permite inferir preocupações com continuidade, sincronização e comunicação em rede, mas **não fornece métricas de qualidade**. Os números abaixo são parâmetros concretos da implementação. Não representam um acordo de desempenho ou capacidade.

| ID | Origem | Categoria e especificação adotada | Verificação e limite |
|---|---|---|---|
| RNF01 | U03 + D | Arquitetura: servidor em monólito modular (`back/`), cliente em `front/` e transmissor em `transmissor/` no computador do professor | Inspeção de módulos e execução compilada; GStreamer é processo filho no servidor e no transmissor |
| RNF02 | U01 + A | Tecnologia: backend em C++17, HTTP com cpp-httplib e serialização nlohmann/json | Build nativo. Bibliotecas são decisões, não requisitos do desenho |
| RNF03 | U02 + A | Interface: React com Vite; navegador do aluno sem instalação de cliente nativo | Build e teste Chrome; Node.js é ferramenta de desenvolvimento/build, não servidor de negócio |
| RNF04 | U04 + A | Persistência: PostgreSQL local, schema `edustream`, acesso libpq | Criação de tabelas e persistência verificáveis no banco; não há banco embutido alternativo |
| RNF05 | I de D04–D06/D13 | Sincronização: preservar a temporização de áudio e vídeo ao codificar, multiplexar e reproduzir | Medido (N01): desalinhamento de 3 a 19 ms entre os PTS de áudio e vídeo, menor que um quadro, sem deriva em ~10 min. Mede os carimbos de tempo, não a percepção de sincronia labial com fonte física |
| RNF06 | I de D10/D13 + A | Temporalidade: contribuição SRT com latência configurada de 200 ms; distribuição HLS com segmentos-alvo de 2 s e buffer do cliente de 3 segmentos | Medido (N01), por loopback: 8,7 s de ponta a ponta (desvio de 17 ms), dos quais 2,4 s até o segmento ser publicado e ~5,5 s de buffer do player; partida em ~6 s. Não é baixa latência: serve a aula expositiva, não a conversa em tempo real |
| RNF07 | I/A | Compatibilidade de mídia: H.264 + AAC (48 kHz estéreo) em MPEG-TS, 1280×720 a 30 fps, proporção de pixel 1:1; vídeo a até 1,8 Mbit/s | Validado com fonte sintética e Chrome. Medido (N01): segmentos de 2,000 ± 0,003 s; taxa de 0,4 Mbit/s com o sinal de teste e 1,9 Mbit/s no pior caso (ruído). Perfil Constrained Baseline observado, não configurado |
| RNF08 | A | Recursos: até `SRT_PORTS` (padrão 10) ingestões simultâneas no servidor e uma captura por transmissor; playlist com até 6 entradas e retenção-alvo de 12 segmentos | Excesso de ingestões recebe 503. Medido (N01): transmissor a 18–31% de um núcleo e 62 MB; ingestão a 2,6% e 39 MB por aula; servidor a 3,9% e 13 MB. Carga com 10 espectadores simultâneos sem erros nem travamentos |
| RNF09 | I/A | Recuperação: detectar transmissor ausente/caído e invalidar estado após reinício | Monitor de 500 ms no servidor. Medido (N01): queda detectada em 5,5–5,7 s, nova tentativa ao vivo em 5–8 s, reprodução sem travamentos em 300 s. Não há retomada automática nem alta disponibilidade |
| RNF10 | A | Proteção de senha: bcrypt via pgcrypto, custo 10; não persistir senha em texto puro | Inspecionar `password_hash` e autenticação; não há recuperação de senha nem MFA |
| RNF11 | A | Sessão: token aleatório de 32 bytes, hash SHA-256 no banco, validade fixa de 12 h; cookie HttpOnly/SameSite=Strict | Sessão e logout testados; expiração não foi testada aguardando 12 h. Sem renovação deslizante |
| RNF12 | I/A | Autorização: validar perfil/propriedade no servidor e sessão nas rotas de mídia | Testes de aluno, outro professor e acesso anônimo; não há matrícula privada por turma |
| RNF13 | A | Validação e abuso: SQL parametrizado, campos limitados, payload máximo de 16.384 bytes e limite agregado de 20 tentativas de login/cadastro por IP por minuto | Origem externa e entradas inválidas testadas; rate limit está em memória por processo e não cobre todos os endpoints |
| RNF14 | A | Transporte web: mesma origem; rejeitar Origin divergente em POST; cabeçalhos nosniff, DENY, same-origin e no-store em API/mídia. O Transmissor fala com o servidor por HTTPS (WinHTTP, certificado validado pelo Windows, sem seguir redirecionamentos) | HTTP no ambiente local. O servidor não termina TLS: HTTPS depende de proxy reverso com certificado confiável e `COOKIE_SECURE=true`. O ramo HTTPS do Transmissor não foi exercitado nos testes automatizados, que usam `http://127.0.0.1` |
| RNF15 | I/A | Ciclo de processos: GStreamer sem janela, argumentos citados sem shell, apenas o log herdado, Job Object com kill-on-close | Vale para servidor e transmissor; nenhuma captura sobrevive ao processo pai |
| RNF16 | A | Integridade: chaves estrangeiras, unicidade de e-mail, estados/perfis limitados e migration inicial transacional/idempotente | Inspeção do SQL e testes de persistência. Não há backup/restauração automatizados nem transação abrangendo todo fluxo de criação de sessão |
| RNF17 | A | Concorrência: 12 workers HTTP, uma conexão PostgreSQL protegida por mutex, mutex no controle de ingestões e thread de monitoramento | Evita uso concorrente da mesma conexão e estados inconsistentes. Não é desenho para múltiplas instâncias do servidor |
| RNF18 | A | Usabilidade: interface em português, estados vazios, mensagens e separação de controles por perfil | Teste de navegação; datas/horários exibidos na localidade pt-BR do navegador |
| RNF19 | A | Responsividade: adaptar painel e sala a larguras menores | Ausência de transbordamento validada em 390×844; isso não certifica todos os dispositivos |
| RNF20 | A | Acessibilidade inicial: labels, nomes de botões, regiões de aviso, foco visível e redução de movimento | Inspeção do código; conformidade WCAG, leitor de tela, contraste integral e foco do modal não foram auditados |
| RNF21 | I/A | Observabilidade: logs do servidor e de cada pipeline, mensagens de erro e endpoint de saúde | Arquivos consultáveis localmente; sem métricas históricas, monitoramento externo ou trilha de auditoria de usuário |
| RNF22 | U03/U04 + A | Implantação/configuração: scripts PowerShell, `.env` fora do Git, artefatos e ferramentas locais; porta padrão 8080 | Scripts usados no ambiente. Sistema operacional deve permitir rede e dispositivos; não há instalador de produto completo |
| RNF23 | U03 + A | Manutenibilidade: responsabilidades separadas, formatação e dependências identificadas; player carregado sob demanda | Inspeção de estrutura e build. Implementação compacta sem framework de injeção ou fronteiras de módulos impostas pelo compilador |
| RNF24 | A | Testabilidade: testes de pipeline, API e navegador com mídia sintética, sem abrir dispositivos reais | `pipeline-smoke`, sete testes de integração, um fluxo E2E e o script de medição de RNFs, registrados em `VALIDACAO.md`; não equivalem a cobertura exaustiva |
| RNF26 | A | Credencial do dispositivo: token aleatório entregue ao Transmissor, guardado no servidor só como hash SHA-256 e, no computador, cifrado com DPAPI da conta do Windows; enviado como `Authorization: Bearer` | Inspeção de código e fluxo E2E de vínculo/desvínculo. Não há rotação automática do token |
| RNF25 | A, condicionada ao ambiente | Plataforma: servidor e transmissor para Windows x64 com GStreamer 1.28 (SRT, x264, AAC, Media Foundation, WASAPI2); PostgreSQL 17 no servidor | Outros sistemas operacionais e navegadores não estão homologados |

## 5. Regras de negócio

| ID | Regra adotada | Requisitos relacionados |
|---|---|---|
| RN01 | Somente perfil `teacher` cria aulas | RF09, RF10 |
| RN02 | Somente o professor vinculado em `teacher_id` inicia/encerra uma aula, e apenas por um Transmissor vinculado à sua conta | RF01, RF02, RF09, RF28 |
| RN03 | Cada transmissor mantém no máximo uma captura; o servidor aceita até `SRT_PORTS` aulas ao vivo simultâneas, uma ingestão por aula | RF01, RF21, RNF08 |
| RN04 | A aula só passa a `live` quando a primeira playlist HLS é gravada pela ingestão; até lá fica `starting` (limite de 30 s) | RF01, RF05, RF21 |
| RN05 | Aula `ended` não é reiniciável; deve ser criada outra sala | RF02, RF10, RF14 |
| RN06 | Aula `failed` ou `starting` admite nova tentativa (que substitui a anterior); `live` precisa ser encerrada antes; erros de validação apenas rejeitam a ação | RF21–RF23 |
| RN07 | Mídia é servida somente para aula `live`, sessão válida e chave correspondente à tentativa atual | RF06, RNF12 |
| RN08 | Chat aceita envio somente ao vivo; leitura permanece disponível após encerramento | RF14, RF25 |
| RN09 | Presença é por usuário e aula, sem duplicação por abas; proprietário é excluído da contagem | RF24 |
| RN10 | Qualquer usuário autenticado pode visualizar salas; conhecer o link não substitui autenticação | RF07, RF09, RF19 |
| RN11 | E-mail é convertido para minúsculas e deve ser único; papel é escolhido no cadastro | RF15, RF16 |
| RN12 | Histórico contém metadados/chat, sem replay de gravação | RF14 |
| RN13 | Webcam e microfone são os do computador onde o Transmissor executa (o do professor), nunca os do servidor | RF03, RF04 |
| RN14 | Fechar a página do Transmissor não encerra a aula; fechar o executável do Transmissor interrompe o fluxo e o servidor marca `failed` em até ~10 s. Use “Encerrar transmissão” | RF02, RF22 |
| RN16 | Um computador só recebe comandos se estiver vinculado a uma conta de professor e online; um código de vinculação vale uma vez e por 10 min | RF01, RF28 |
| RN15 | Fonte e dispositivos são escolhidos antes do início; não podem ser trocados durante a transmissão | RF01, RF20 |

**Precisão sobre presença:** a interface chama o indicador de alunos presentes, mas o backend conta qualquer usuário autenticado não proprietário que envie heartbeat, inclusive outro professor. Não é chamada escolar nem prova de que o participante está assistindo ao vídeo.

## 6. Estados e transições

| Estado atual | Evento | Resultado |
|---|---|---|
| inexistente | Criar sala válida | `ready` |
| `ready`, `starting` ou `failed` | Transmissor do proprietário sinaliza início com fonte válida | `starting`; nova ingestão, porta, senha e `stream_key`; limpa erro/término anteriores |
| `starting` | Primeira playlist HLS gravada pela ingestão | `live`; registra o início |
| `starting` | Nenhuma mídia em 30 s ou ingestão terminou | `failed` com diagnóstico |
| qualquer estado | Fonte inválida, sem permissão, GStreamer ausente, porta indisponível ou limite atingido | Requisição rejeitada; estado preservado |
| `starting`, `live` ou `failed` | Encerramento pelo proprietário (Transmissor) | `ended`; registra término e remove presença |
| `live` | Fluxo parado por 10 s ou ingestão terminou | `failed`; registra término e erro |
| `starting`/`live` persistido | Servidor reinicia | `failed`; registra interrupção |
| `live` ou `ended` | Tentativa de início | Rejeição 409 |

## 7. Itens fora do escopo e pendentes

Não implementados: gravação/replay, transmissão de tela, upload de vídeos, captura da webcam pelo navegador (a captura usa o Transmissor nativo), vídeo bidirecional, chamadas com múltiplos professores, matrículas/turmas privadas, agenda, notificações, recuperação/alteração de senha, edição/exclusão de aula, moderação de chat, anexos, legendas, pré-visualização local da câmera, ajuste de qualidade, bitrate adaptativo, exportação de frequência e painel administrativo.

Aferidos num único computador em 02/12/2026 ([VALIDACAO.md](VALIDACAO.md), N01): latência de ponta a ponta, sincronismo de carimbos A/V, taxa de bits, CPU/RAM, continuidade, detecção de queda e carga com 10 espectadores simultâneos. Não definidos como metas: duração suportada, SLA de disponibilidade e RPO/RTO. Permanecem pendentes medições entre computadores distintos e pela rede externa, e a acessibilidade completa. A imagem e o áudio físicos foram conferidos manualmente.

Essas ausências são limites explícitos desta versão; não devem ser apresentados como requisitos originais descumpridos, pois a imagem não os estabelece.
