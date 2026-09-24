# Registro de decisões — EduStream

Origem e requisitos: [especificação](ESPECIFICACAO.md) e [requisitos](REQUISITOS.md). Registro retrospectivo das decisões materializadas no código. As alternativas citadas explicam os compromissos técnicos; não indicam que tenha ocorrido benchmark ou avaliação experimental de todas elas.

## ADR01 — Monólito modular com frontend separado no código

**Origem:** U03. **Relacionados:** RNF01, RNF23.

**Contexto:** era necessário separar responsabilidades e manter o modelo de implantação solicitado. **Decisão:** organizar `back/` e `front/`; o executável C++ serve API, mídia e `front/dist` na mesma porta. **Justificativa:** permite desenvolver as camadas separadamente e executar o produto com um servidor de aplicação. **Consequências:** atualização do frontend requer build; backend e frontend compartilham implantação. PostgreSQL é uma dependência externa e GStreamer é um processo filho, não microserviços de negócio.

## ADR02 — C++17, cpp-httplib, nlohmann/json e libpq

**Origem:** U01 + A. **Relacionados:** RNF02, RNF04.

**Contexto:** o núcleo deveria ser escrito em C++, com HTTP e persistência. **Decisão:** C++17, cpp-httplib 0.18.7 e nlohmann/json 3.11.3 com headers no repositório; libpq do PostgreSQL instalado. **Justificativa:** compor um servidor pequeno com dependências identificadas e acesso nativo ao banco. **Consequências:** rotas e regras são compostas explicitamente; não foi adotado um framework completo de aplicação. As bibliotecas HTTP/JSON possuem licenças em `back/vendor/`.

## ADR03 — React/Vite e navegação por hash

**Origem:** U02 + A. **Relacionados:** RF07, RNF03, RNF18.

**Contexto:** era desejável um cliente acessível pelo navegador. **Decisão:** React com módulos de autenticação, painel, sala, criação e player; URL `/#/aula/:id`, sem biblioteca de roteamento. **Justificativa:** a navegação simples por hash evita configurar fallback de rotas no servidor de arquivos. **Consequências:** link pode ser copiado e preservado no login; não há páginas server-rendered nem suporte específico a indexação de salas. Vite com proxy é apenas o modo de desenvolvimento.

## ADR04 — Reunir serviço de streaming e transmissor no host do professor

**Origem:** D03/D08/D09 + U03 + A. **Relacionados:** RF03–RF07, RNF01, RN13.

**Contexto:** a imagem separa conceitualmente computador do professor e serviço de streaming. **Decisão:** manter as responsabilidades, mas executá-las no mesmo computador dentro da implantação do monólito. **Justificativa:** viabiliza a captura local controlada pelo C++ e a demonstração do fluxo inteiro sem provisionar servidor intermediário. **Consequências:** é uma simplificação de implantação do diagrama. Um professor acessando a interface de outro computador controla os dispositivos do servidor; o MVP não implementa ingestão remota de mídia do navegador.

## ADR05 — Distribuir a mídia com HLS sobre HTTP

**Origem:** I de D08–D13 + A. **Relacionados:** RF05, RF06, RF08, RNF06.

**Contexto:** o desenho não escolhe HLS, WebRTC, RTMP ou RTSP. **Decisão:** GStreamer produz playlist e segmentos MPEG-TS; o C++ os entrega por HTTP. **Justificativa:** permite usar a mesma infraestrutura HTTP da aplicação e um player web compatível. **Consequências:** há buffer e atraso de alguns segundos; não existe negociação SDP/ICE, STUN/TURN nem sinalização WebRTC. A função de “sinalização” do desenho é interpretada como controle de estado via API. Não é solução de videoconferência bidirecional.

## ADR06 — Executar GStreamer como processo supervisionado

**Origem:** D06/D07 + A. **Relacionados:** RF01, RF02, RF21–RF23, RNF15.

**Contexto:** o backend precisa iniciar, observar e interromper a pipeline. **Decisão:** usar `gst-launch-1.0.exe` por `CreateProcess`, sem shell intermediário e sem janela; associar o processo a Windows Job Object. **Justificativa:** separa execução da pipeline do código HTTP e permite aproveitar o runtime instalado localmente. **Consequências:** backend depende de APIs Windows e da presença dos plugins. O encerramento fecha o Job Object e termina a captura; não finaliza uma gravação com EOS, apesar de o comando incluir `-e`. Não foi usada integração direta com a API C de GStreamer.

## ADR07 — Dispositivos padrão e fonte sintética

**Origem:** D04/D05 + A. **Relacionados:** RF03, RF04, RF20, RN13, RN15.

**Contexto:** demonstração e testes não deveriam depender da disponibilidade de webcam. **Decisão:** modos `camera` (`ksvideosrc`/`wasapisrc`) e `test` (`videotestsrc pattern=ball`/`audiotestsrc wave=sine volume=0.05`); interface inicia com `test` selecionado. **Justificativa:** exercita processamento e rede com mídia real gerada artificialmente, sem abrir dispositivos físicos. **Consequências:** não há seletor de câmera, microfone, ganho ou captura de tela. O áudio sintético é um tom contínuo; não representa conteúdo de uma aula gravada.

## ADR08 — Perfil fixo de codificação e segmentação

**Origem:** A. **Relacionados:** RF05, RNF06–RNF08.

**Contexto:** os formatos de saída não são definidos na imagem. **Decisão:** vídeo I420, 1280×720, 30 fps; x264 `tune=zerolatency`, `speed-preset=ultrafast`, bitrate-alvo 1.800 kbit/s, intervalo máximo de keyframe 60 quadros; áudio AAC a 128.000 bit/s; HLS com segmento-alvo 2 s, 6 entradas e até 12 segmentos retidos pela pipeline. **Justificativa:** fornecer uma saída fixa reproduzível e privilegiar codificação rápida para o MVP. **Consequências:** não há múltiplas qualidades/ABR. Valores-alvo não são garantias de taxa ou duração exatas. 44,1 kHz e perfil H.264 Constrained Baseline foram observados na validação, mas não são caps explícitos de frequência/perfil no comando.

## ADR09 — hls.js leve com fallback nativo

**Origem:** I de D13 + A. **Relacionados:** RF08, RF23, RNF03, RNF23.

**Contexto:** o player precisa consumir HLS no navegador. **Decisão:** carregar `hls.js/light` sob demanda, com `liveSyncDurationCount=3` e `maxBufferLength=15`; tentar HLS nativo quando hls.js não é suportado; iniciar com som desativado. **Justificativa:** reduzir o JavaScript inicial e acomodar as políticas de autoplay. **Consequências:** o usuário ativa o som; controles completos dependem do navegador. A interface oferece reconexão para erros fatais de hls.js; o fallback nativo não possui a mesma instrumentação de falhas. Compatibilidade fora do Chrome não foi validada.

## ADR10 — Uma captura e quatro estados de aula

**Origem:** I/A. **Relacionados:** RF01, RF02, RF21–RF23, RN03–RN06.

**Contexto:** múltiplas solicitações poderiam disputar os dispositivos e publicar estados inconsistentes. **Decisão:** serializar controle da captura com mutex e manter `ready`, `live`, `ended`, `failed`. Confirmar início após playlist com mais de 20 bytes, consultada a cada 100 ms por até 200 tentativas. **Justificativa:** não anunciar sucesso antes da preparação da mídia e evitar duas pipelines na instância. **Consequências:** iniciar bloqueia operações que disputam o mesmo mutex enquanto prepara a captura; não há fila de aulas. Aula encerrada exige nova sala; falha permite tentativa manual. O teste de prontidão não garante continuidade futura.

## ADR11 — Reconciliar falhas por consulta e reinício

**Origem:** I/A. **Relacionados:** RF22, RF23, RNF09.

**Contexto:** uma captura pode terminar inesperadamente e deixar `live` no banco. **Decisão:** verificar o processo em operações de saúde/controle; rotas de listagem/detalhe chamam a verificação. Na inicialização do servidor, marcar aulas `live` remanescentes como `failed`. **Justificativa:** refletir interrupções no catálogo e liberar nova tentativa. **Consequências:** não há watchdog autônomo; sem consultas, a reconciliação não é imediata. Não há retomada automática, e executar várias instâncias contra o mesmo schema conflita com essa estratégia.

## ADR12 — PostgreSQL para dados e disco para mídia

**Origem:** U04 + A. **Relacionados:** RNF04, RNF16, RF14.

**Contexto:** contas, salas e mensagens precisam sobreviver ao processo. **Decisão:** tabelas `users`, `sessions`, `lessons`, `attendance`, `messages` no schema `edustream`; segmentos/logs em `back/runtime/<chave>`. **Justificativa:** aproveitar o PostgreSQL disponível e separar metadados da mídia temporária. **Consequências:** não são armazenados vídeos binários no banco. A migration inicial é transacional/idempotente, mas não constitui sistema completo de versionamento de migrations. Diretórios encerrados permanecem para diagnóstico; não há rotina de expurgo global, backups ou armazenamento em nuvem.

## ADR13 — Conexão única com consultas parametrizadas

**Origem:** A. **Relacionados:** RNF13, RNF16, RNF17.

**Contexto:** a API usa múltiplas threads e recebe dados externos. **Decisão:** `PQexecParams`, uma conexão compartilhada sob mutex, recursos liberados por RAII e timeout inicial de conexão de 5 s. **Justificativa:** evitar interpolação SQL e uso simultâneo inseguro da mesma conexão no MVP. **Consequências:** consultas são serializadas, sem pool; não há política explícita de reconexão automática. Uma falha de banco pode impedir a inicialização ou gerar erro de API.

## ADR14 — Cadastro por perfil e autorização por proprietário

**Origem:** I de D01/D11 + A. **Relacionados:** RF09, RF15, RNF12.

**Contexto:** os dois atores precisam de experiências distintas. **Decisão:** oferecer cadastro aberto com escolha `teacher`/`student` e verificar `teacher_id` nas ações de controle. **Justificativa:** tornar os papéis demonstráveis sem provisionamento manual. **Consequências:** autenticação não foi solicitada na imagem, mas foi acrescentada; qualquer pessoa que consiga acessar o cadastro pode escolher professor. Não há verificação institucional nem isolamento de turmas; todos os autenticados consultam o catálogo.

## ADR15 — Senhas bcrypt e sessões revogáveis

**Origem:** A. **Relacionados:** RF16–RF18, RNF10, RNF11.

**Contexto:** era necessário autenticar sem guardar a senha fornecida pelo usuário. **Decisão:** bcrypt com custo 10 via pgcrypto; tokens de 256 bits gerados com `BCryptGenRandom`; guardar somente SHA-256 do token no banco; cookie HttpOnly/SameSite=Strict com 43.200 s. **Justificativa:** manter sessão revogável no logout e evitar token de sessão acessível ao JavaScript. **Consequências:** exige consulta ao banco por autenticação; expiração é fixa, várias sessões são possíveis, não há refresh token, MFA ou recuperação de senha. Sessões vencidas são limpas durante novas autenticações.

## ADR16 — Mesma origem, validação e proteções HTTP básicas

**Origem:** A. **Relacionados:** RF21, RNF13, RNF14.

**Contexto:** formulários, mídia e API compartilham a aplicação. **Decisão:** não abrir CORS; em POST, validar `Origin` quando presente contra `Host`; limitar payload e tentativas de autenticação; usar cabeçalhos de proteção e caminhos de mídia com padrão restrito. **Justificativa:** reduzir superfícies de abuso sem introduzir serviços adicionais. **Consequências:** requisições sem Origin não são rejeitadas por essa regra; o rate limit conta também sucessos e é por IP/processo. A verificação ocorre no handler após leitura do corpo para evitar reset TCP observado no Windows. Não há alegação de segurança auditada ou prontidão para exposição pública.

## ADR17 — Atualização por consultas periódicas

**Origem:** A. **Relacionados:** RF11, RF22, RF24–RF27.

**Contexto:** estado, mensagens e presença precisam se atualizar sem recarga manual. **Decisão:** painel/saúde a cada 5 s, sala/chat a cada 4 s e heartbeat a cada 15 s; presença válida por 35 s. **Justificativa:** reutilizar HTTP e manter lógica simples. **Consequências:** não há WebSocket/SSE; mudanças podem demorar a aparecer, e cada cliente gera consultas repetidas. “Atualizado em tempo real” na interface significa atualização periódica, não entrega instantânea.

## ADR18 — Chat e presença como extensões do MVP

**Origem:** A. **Relacionados:** RF24, RF25.

**Contexto:** o desenho prevê assistir, mas não explicita interação escrita. **Decisão:** acrescentar chat textual persistido e contagem de usuários não proprietários com heartbeat. **Justificativa:** apoiar dúvidas e fornecer uma indicação simples de participação. **Consequências:** são funcionalidades adicionais. Mensagens ficam limitadas às últimas 100 na consulta; não há edição/moderação, anexos ou paginação. Presença não mede tempo assistido e pode incluir outro professor.

## ADR19 — Catálogo, busca local, compartilhamento e histórico

**Origem:** I de D11 + A. **Relacionados:** RF10–RF14, RF19.

**Contexto:** “acessar aula” precisa de um caminho concreto na interface. **Decisão:** criar salas com metadados, catálogo de até 200 registros, filtros/busca no navegador, área pessoal e histórico por estado `ended`; copiar URL por Clipboard API. **Justificativa:** permitir encontrar e divulgar a aula sem serviço externo. **Consequências:** busca e contadores abrangem somente registros carregados, não todo banco acima desse limite; não há paginação ou filtro dedicado a falhas. Link `localhost` não funciona como endereço do professor para outro computador. Histórico não significa gravação.

## ADR20 — Interface responsiva e recursos básicos de acessibilidade

**Origem:** A. **Relacionados:** RF27, RNF18–RNF20.

**Contexto:** o cliente deve ser utilizável em diferentes tamanhos de janela. **Decisão:** CSS responsivo, estados visuais identificados, labels, botões nomeados, avisos, foco visível e preferência de redução de movimento; identidade visual própria em verde, sem referência estética no diagrama. **Justificativa:** tornar os controles compreensíveis e a apresentação consistente. **Consequências:** não há certificação de acessibilidade. Fontes são solicitadas ao Google Fonts, com fontes locais de fallback; a operação funcional não depende de esse download ter sucesso.

## ADR21 — Ferramentas locais, scripts e configuração externa

**Origem:** U01/U03/U04 + A. **Relacionados:** RNF22, RNF25.

**Contexto:** o compilador global encontrado era antigo, e o ambiente precisava de GStreamer. **Decisão:** LLVM-MinGW e bundle oficial de GStreamer em `.tools`, scripts de setup/build/start/stop e `.env` ignorado pelo Git; usar PostgreSQL já instalado. **Justificativa:** construir sem substituir o compilador global e manter o ambiente reproduzível. **Consequências:** setup depende de downloads e ferramentas prévias; build usa Node/npm e bibliotecas do PostgreSQL. Runtime padrão usa HTTP/8080 e `0.0.0.0`. A senha não é incluída nesta documentação; caminhos específicos podem exigir ajuste ao mover o projeto.

## ADR22 — Validar mídia sintética e registrar os limites

**Origem:** A. **Relacionados:** RF20, RNF24.

**Contexto:** confirmar uma resposta HTTP não prova que a aula possa ser reproduzida. **Decisão:** testes reais de API/banco/HLS, E2E Chrome com sessões separadas e inspeção de segmento com `gst-discoverer`. **Justificativa:** verificar autorização, fluxo de mídia e experiência do usuário sem depender de captura física. **Consequências:** os testes deixam registros temporários que são removidos; logs/artefatos podem permanecer. Não comprovam câmera real, áudio audível em hardware, múltiplos espectadores sob carga, acesso externo ou compatibilidade de todos os navegadores.
