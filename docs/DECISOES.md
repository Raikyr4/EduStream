# Registro de decisões — EduStream

Origem e requisitos: [especificação](ESPECIFICACAO.md) e [requisitos](REQUISITOS.md). Registro retrospectivo das decisões materializadas no código. As alternativas citadas explicam os compromissos técnicos; não indicam que tenha ocorrido benchmark ou avaliação experimental de todas elas.

## ADR01 — Monólito modular com frontend separado no código

**Origem:** U03 + D. **Relacionados:** RNF01, RNF23.

**Contexto:** era necessário separar responsabilidades e manter o modelo de implantação solicitado, sem perder as fronteiras do diagrama. **Decisão:** organizar `back/` (Servidor de Sinalização/Streaming), `transmissor/` (Aplicação EduStream Transmissor) e `front/` (Cliente EduStream e página do Transmissor). O servidor é um monólito modular: um executável C++ serve API, sinalização, mídia HLS e `front/dist` na mesma porta. **Justificativa:** permite desenvolver as camadas separadamente e executar o serviço central com um único servidor de aplicação, enquanto a captura fica no computador do professor como exige o desenho. **Consequências:** atualização do frontend requer build; servidor e transmissor compartilham código C++ (`process.hpp`, `pipelines.hpp`). PostgreSQL é dependência externa e GStreamer é processo filho supervisionado, não microserviço de negócio.

## ADR02 — C++17, cpp-httplib, nlohmann/json e libpq

**Origem:** U01 + A. **Relacionados:** RNF02, RNF04.

**Contexto:** o núcleo deveria ser escrito em C++, com HTTP e persistência. **Decisão:** C++17, cpp-httplib 0.18.7 e nlohmann/json 3.11.3 com headers no repositório; libpq do PostgreSQL instalado. **Justificativa:** compor um servidor pequeno com dependências identificadas e acesso nativo ao banco. **Consequências:** rotas e regras são compostas explicitamente; não foi adotado um framework completo de aplicação. As bibliotecas HTTP/JSON possuem licenças em `back/vendor/`.

## ADR03 — React/Vite e navegação por hash

**Origem:** U02 + A. **Relacionados:** RF07, RNF03, RNF18.

**Contexto:** era desejável um cliente acessível pelo navegador. **Decisão:** React com módulos de autenticação, painel, sala, criação e player; URL `/#/aula/:id`, sem biblioteca de roteamento. **Justificativa:** a navegação simples por hash evita configurar fallback de rotas no servidor de arquivos. **Consequências:** link pode ser copiado e preservado no login; não há páginas server-rendered nem suporte específico a indexação de salas. Vite com proxy é apenas o modo de desenvolvimento.

## ADR04 — Transmissor no computador do professor e serviço de streaming separado

**Origem:** D02/D03/D07/D08/D09 + A. **Relacionados:** RF01–RF07, RNF01, RN13.

**Contexto:** a imagem separa o “Computador do Professor” (captura, pipeline e Aplicação EduStream Transmissor) do “Serviço de Streaming”, ligados pela seta “Fluxo multimídia”. A versão anterior reunia tudo no servidor: o navegador do professor pedia ao servidor que abrisse a câmera *do servidor*. **Decisão:** criar a **Aplicação EduStream Transmissor** (`transmissor/`, C++), executada no computador do professor. O professor inicia/encerra a aula nela; ela controla a pipeline GStreamer local (webcam + microfone) e envia o fluxo ao **Servidor de Sinalização/Streaming** (`back/`), que pode estar em outra máquina. **Justificativa:** reproduz as fronteiras e setas do desenho e permite que o professor transmita de qualquer computador da rede sem acesso ao servidor. **Consequências:** há dois executáveis; o professor executa o transmissor (com GStreamer) na sua máquina. O servidor continua precisando do GStreamer, apenas para reempacotar o fluxo recebido. Em uma demonstração local ambos podem rodar no mesmo computador.

## ADR05 — SRT para o fluxo multimídia e HLS para a distribuição

**Origem:** I de D08–D13 + A. **Relacionados:** RF05, RF06, RF08, RNF06.

**Contexto:** o desenho não escolhe protocolos. É preciso (a) levar o fluxo do transmissor ao serviço de streaming atravessando a rede e (b) entregá-lo a navegadores. **Decisão:** o transmissor multiplexa H.264 + AAC em MPEG-TS e envia por **SRT** (UDP, modo *caller*, criptografia AES-128 com senha de uso único). O servidor escuta numa porta SRT por aula (*listener*), demultiplexa e grava **HLS** (playlist + segmentos MPEG-TS de ~2 s) **sem recodificar**; o C++ entrega os arquivos por HTTP autenticado. **Justificativa:** SRT foi projetado para contribuição ao vivo pela rede com recuperação de perdas e é suportado nativamente pelo GStreamer; HLS reproduz em navegadores sem plugin. **Consequências:** atraso de alguns segundos (buffer HLS + latência SRT de 200 ms); portas UDP `SRT_PORT` a `SRT_PORT+SRT_PORTS-1` precisam estar liberadas no servidor. Não existe negociação SDP/ICE nem WebRTC: a “sinalização” do desenho é a troca de controle via API (início/encerramento, endpoint e senha de ingestão, estados da aula).

## ADR06 — Executar GStreamer como processo supervisionado

**Origem:** D06/D07 + A. **Relacionados:** RF01, RF02, RF21–RF23, RNF15.

**Contexto:** transmissor e servidor precisam iniciar, observar e interromper pipelines. **Decisão:** usar `gst-launch-1.0.exe` por `CreateProcessW`, sem shell e sem janela, com argumentos citados segundo as regras do Windows e valores de propriedades citados na sintaxe do GStreamer (`process.hpp`); somente o handle do log é herdado; o processo fica num Job Object *kill-on-close*. As pipelines são montadas num único módulo (`pipelines.hpp`) usado pelos dois executáveis e pelo teste `pipeline-smoke`. **Justificativa:** separa a execução da mídia do código HTTP, evita injeção de comandos por caminhos/nomes de dispositivos e garante que nenhuma captura sobreviva ao processo pai. **Consequências:** dependência de APIs Windows e dos plugins instalados. Encerrar termina o processo; não há finalização com EOS. Não foi usada a API C do GStreamer.

## ADR07 — Webcam e microfone escolhidos no transmissor; fonte sintética para testes

**Origem:** D04/D05 + A. **Relacionados:** RF03, RF04, RF20, RN13, RN15.

**Contexto:** o desenho exige captura de vídeo da webcam e de áudio do microfone do professor; demonstrações e testes automatizados não deveriam depender de hardware. **Decisão:** o transmissor lista os dispositivos com `gst-device-monitor-1.0` (Media Foundation para vídeo, WASAPI2 para áudio, excluindo *loopback* de alto-falantes) e captura com `mfvideosrc`/`wasapi2src`, com opção “padrão do sistema”. A fonte **Webcam e microfone** é o padrão; **Sinal de teste** (`videotestsrc pattern=ball`/`audiotestsrc`) é opcional. A interface envia apenas o identificador do dispositivo; o caminho real nunca sai do transmissor. **Justificativa:** atende o desenho e mantém testes reproduzíveis. **Consequências:** não há captura de tela, ajuste de ganho ou pré-visualização local antes do início; o professor confere a imagem pela sala no EduStream.

## ADR08 — Perfil fixo de codificação e segmentação

**Origem:** A. **Relacionados:** RF05, RNF06–RNF08.

**Contexto:** os formatos de saída não são definidos na imagem. **Decisão:** no transmissor, vídeo I420 1280×720 a 30 fps com proporção de pixel 1:1 (barras quando a câmera tem outra proporção); x264 `tune=zerolatency`, `speed-preset=ultrafast`, 1.800 kbit/s, keyframe a cada 60 quadros e SPS/PPS repetidos (`config-interval=-1`) para o servidor poder entrar no fluxo a qualquer momento; áudio 48 kHz estéreo, AAC 128 kbit/s. No servidor, HLS com segmento-alvo de 2 s, 6 entradas e até 12 segmentos. **Justificativa:** saída fixa, reproduzível e de codificação rápida no computador do professor. **Consequências:** não há múltiplas qualidades/ABR; valores-alvo não são garantias exatas.

## ADR09 — hls.js leve com fallback nativo

**Origem:** I de D13 + A. **Relacionados:** RF08, RF23, RNF03, RNF23.

**Contexto:** o player precisa consumir HLS no navegador. **Decisão:** carregar `hls.js/light` sob demanda, com `liveSyncDurationCount=3` e `maxBufferLength=15`; tentar HLS nativo quando hls.js não é suportado; iniciar com som desativado. **Justificativa:** reduzir o JavaScript inicial e acomodar as políticas de autoplay. **Consequências:** o usuário ativa o som; controles completos dependem do navegador. A interface oferece reconexão para erros fatais de hls.js; o fallback nativo não possui a mesma instrumentação de falhas. Compatibilidade fora do Chrome não foi validada.

## ADR10 — Ingestões simultâneas e cinco estados de aula

**Origem:** I/A. **Relacionados:** RF01, RF02, RF21–RF23, RN03–RN06.

**Contexto:** com a captura no computador de cada professor, o servidor pode receber várias aulas ao mesmo tempo; o início passou a ter duas etapas (sinalização e chegada da mídia). **Decisão:** estados `ready → starting → live → ended`, com `failed`. `start` abre a ingestão, devolve porta e senha e marca `starting`; a aula vira `live` quando a primeira playlist HLS é gravada. Uma porta SRT por aula ao vivo, até `SRT_PORTS` (padrão 10) simultâneas; cada transmissor mantém uma captura por vez. Operações de controle são serializadas por mutex. **Justificativa:** não anunciar “ao vivo” antes de existir mídia e permitir várias turmas. **Consequências:** novo `start` em `starting` substitui a tentativa pendente; `live` exige encerrar antes; aula `ended` exige nova sala. Capacidade real de CPU/banda não foi aferida.

## ADR11 — Monitor de ingestão e reconciliação

**Origem:** I/A. **Relacionados:** RF22, RF23, RNF09.

**Contexto:** o transmissor pode cair, perder a rede ou ser fechado sem encerrar a aula; o `srtsrc` do servidor não termina sozinho quando o transmissor some. **Decisão:** uma thread do servidor verifica cada ingestão a cada 500 ms: promove `starting → live` quando a playlist surge; marca `failed` se o processo de ingestão termina, se nenhuma mídia chega em `INGEST_CONNECT_TIMEOUT` (30 s) ou se a playlist deixa de ser atualizada por `INGEST_STALE_TIMEOUT` (10 s). Na inicialização do servidor, aulas `starting`/`live` remanescentes viram `failed`. O transmissor também consulta o servidor a cada 2 s e para sua pipeline se a aula falhar ou terminar. **Justificativa:** refletir interrupções no catálogo sem depender de consultas dos clientes e liberar nova tentativa. **Consequências:** há atraso de até ~10 s para detectar uma queda; não há retomada automática; várias instâncias do servidor contra o mesmo schema conflitam.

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

**Contexto:** o compilador global encontrado era antigo, e o ambiente precisava de GStreamer. **Decisão:** LLVM-MinGW em `.tools`; GStreamer oficial instalado em `C:\Program Files\gstreamer` é reutilizado (detecção automática), com o bundle pip em `.tools` como alternativa. Scripts `setup`, `build`, `start` (servidor), `transmissor` (computador do professor) e `stop`; `back/.env` e `transmissor/.env` ignorados pelo Git; PostgreSQL já instalado. **Justificativa:** construir sem substituir o compilador global e manter o ambiente reproduzível. **Consequências:** setup depende de downloads; o servidor usa HTTP/8080 em `0.0.0.0` e UDP 9000+ para SRT; o transmissor escuta somente em `127.0.0.1:8090`.

## ADR22 — Validar o fluxo real e registrar os limites

**Origem:** A. **Relacionados:** RF20, RNF24.

**Contexto:** confirmar uma resposta HTTP não prova que a aula possa ser reproduzida. **Decisão:** `pipeline-smoke` executa as pipelines reais do transmissor e do servidor (SRT → HLS) sem banco; os testes de API/banco disparam uma pipeline de transmissor real e verificam HLS, queda do transmissor e o controle pela aplicação Transmissor; o E2E no Chrome cobre professor (Transmissor + sala), aluno e chat; os segmentos são inspecionados com `gst-discoverer`. **Justificativa:** verificar autorização, fluxo de mídia e experiência do usuário. **Consequências:** os testes automatizados usam a fonte sintética; não comprovam áudio audível em hardware, carga, acesso externo nem todos os navegadores.

## ADR23 — Página local do Transmissor restrita ao computador do professor

**Origem:** A. **Relacionados:** RF01, RF02, RNF12, RNF14.

**Contexto:** o transmissor expõe uma página HTTP para o professor controlar a captura; qualquer site aberto no navegador poderia tentar acioná-la. **Decisão:** escutar apenas em `127.0.0.1`; aceitar somente `Host` de loopback (bloqueia *DNS rebinding*) e, em POST, somente `Origin` de loopback (bloqueia CSRF); aceitar apenas contas de professor; guardar o cookie do servidor em memória, nunca no navegador. O servidor recusa servir `transmissor.html`. **Justificativa:** a câmera e o microfone só podem ser acionados pelo próprio professor. **Consequências:** a página local não controla mais o início no fluxo principal, que passou ao portal (ADR25); continua oferecendo vínculo, diagnóstico e parada de emergência.

## ADR24 — Senha de ingestão de uso único fora do banco

**Origem:** A. **Relacionados:** RF06, RNF12.

**Contexto:** a porta SRT fica exposta na rede; um terceiro não pode injetar vídeo numa aula. **Decisão:** a cada `start` o servidor gera 128 bits aleatórios como senha SRT (AES-128), devolvida somente ao professor proprietário na resposta de sinalização e mantida só em memória. Cada tentativa também gera nova `stream_key` para os caminhos HLS. **Justificativa:** apenas o transmissor autorizado consegue publicar o fluxo. **Consequências:** reiniciar o servidor invalida a ingestão em curso (a aula vira `failed`).

## ADR25 — Transmissor vinculado por código e comandado pelo portal

**Origem:** D02 + A. **Relacionados:** RF01, RF02, RF28, RN16, RNF26.

**Contexto:** no diagrama o professor inicia e encerra a aula, e a captura acontece no seu computador. Exigir login separado no Transmissor obrigava o professor a operar duas interfaces e a digitar a senha da conta numa página local. O computador do professor normalmente está atrás de NAT, então o servidor não consegue abrir conexão até ele. **Decisão:** o Transmissor pede ao servidor um código de vinculação (10 caracteres, 10 min) e recebe uma credencial de dispositivo. O professor confirma o código no portal, que associa o computador à sua conta. Daí em diante, o portal registra comandos (`start`, `stop`, `refresh`) com validade de 20 s, e o Transmissor os busca por consulta periódica a cada 1 s (`/api/transmitters/poll`), informando também estado e dispositivos. **Justificativa:** o professor controla tudo pela sala, sem expor a senha da conta ao aplicativo local, e a conexão sempre parte do computador do professor, o que atravessa NAT e firewall sem configuração. **Consequências:** o início tem até ~1 s de espera pela consulta; o servidor recebe uma requisição por segundo por Transmissor aberto; um computador sem consulta há mais de 12 s aparece offline. O login local foi mantido para testes de integração.

## ADR26 — HTTPS no Transmissor com WinHTTP e credencial protegida por DPAPI

**Origem:** A. **Relacionados:** RNF14, RNF26.

**Contexto:** com o servidor publicado, a credencial de dispositivo e os comandos trafegam pela Internet; a credencial também precisa sobreviver a reinícios do computador. **Decisão:** para endereços `https://`, o Transmissor usa WinHTTP, que valida o certificado pelo repositório do Windows e não segue redirecionamentos. A credencial persistida é cifrada com `CryptProtectData` (DPAPI) da conta do Windows; no servidor só fica o hash SHA-256. **Justificativa:** usa a pilha TLS e o repositório de certificados do próprio sistema, sem incluir OpenSSL no executável, e impede que outra conta do computador reutilize a credencial copiando o arquivo. **Consequências:** o servidor continua sem TLS próprio e depende de proxy reverso; a solução é específica do Windows, como o resto do Transmissor.
