# EduStream — análise do diagrama e decisões

Esta é a visão técnica resumida. A [especificação completa](ESPECIFICACAO.md) reúne requisitos, origem de cada interpretação, [decisões detalhadas](DECISOES.md), funcionalidades e rastreabilidade.

O diagrama descreve dois atores: professor, que inicia e encerra uma aula, e aluno, que acessa e reproduz seu fluxo de áudio/vídeo. No computador do professor, duas fontes de captura alimentam uma pipeline GStreamer. Um serviço intermediário distribui a mídia para os clientes.

## Correspondência com a implementação

| Diagrama | Implementação |
|---|---|
| Aplicação EduStream Transmissor | React: sala do professor e controles de início/encerramento |
| Captura de vídeo Webcam | `ksvideosrc`, dispositivo padrão do Windows |
| Captura de áudio Microfone | `wasapisrc`, entrada padrão do Windows |
| Pipeline GStreamer | Conversão/escala → H.264 + AAC → `hlssink2` |
| Servidor de sinalização/streaming | API HTTP C++ para controle e distribuição dos segmentos HLS |
| Rede / Internet | HTTP no MVP local; HTTPS e acesso externo precisam de configuração de implantação |
| Cliente EduStream | React, perfil aluno, acesso à sala por link |
| Reprodutor Áudio/Vídeo | `hls.js` / HLS nativo do navegador |

Foi escolhido **HLS**, que utiliza playlist e segmentos MPEG-TS via HTTP. Não há negociação SDP/ICE: o papel de controle é feito pela API. Não se trata de WebRTC nem de streaming com latência subsegundo. A latência típica esperada é de alguns segundos, variando conforme o buffer e a rede.

## Monólito modular

Um executável C++ hospeda a API, o frontend compilado e os arquivos de mídia. O GStreamer é um processo filho nativo supervisionado pelo backend, não um microserviço. O PostgreSQL guarda metadados; os segmentos temporários ficam no disco. O perfil de desenvolvimento usa Vite com proxy, mas a implantação local usa somente a porta 8080.

```text
Professor (React) ──HTTP──> C++ / controle de aulas
                             │
                  processo supervisionado
                             ▼
Webcam + microfone ──> GStreamer ──> segmentos HLS
                                           │
Aluno (React + hls.js) <──HTTP── C++ / mídia autenticada

C++: autenticação · aulas · transmissão · presença · chat
                         │
                         └── libpq ──> PostgreSQL / schema edustream
```

### Módulos

- `auth.hpp`: cadastro, senha bcrypt via pgcrypto, sessões de 12 horas e tokens aleatórios do Windows.
- `lessons.hpp`: criação/listagem, propriedade da aula, mensagens e presença com expiração de 35 segundos.
- `streaming.hpp`: inicialização do GStreamer, espera da playlist, encerramento e detecção de falhas; apenas uma captura simultânea por servidor.
- `database.hpp`: acesso libpq com parâmetros, RAII e exclusão mútua para a conexão.
- `main.cpp`: composição dos módulos, rotas HTTP, limites e tratamento de erros.
- `front/src/Player.jsx`: ciclo de vida e recuperação manual do player HLS.
- `front/src/AuthScreen.jsx`, `Dashboard.jsx`, `Room.jsx` e `CreateLesson.jsx`: módulos de interface separados; `App.jsx` compõe a aplicação.

### Ciclo de uma aula

`ready → live → ended`, com transição para `failed` quando a captura falha ou o backend reinicia durante a transmissão. Uma aula com falha permite nova tentativa; uma aula encerrada não pode ser reiniciada. Cada tentativa cria uma chave de mídia nova. Apenas o professor proprietário pode iniciar/encerrar. Outro professor não consegue assumir a captura.

### Limites explícitos do MVP

- O backend precisa estar **no computador do professor**, pois captura seus dispositivos locais. Abrir a interface de professor remotamente não muda a origem da captura.
- Uma transmissão por vez; vários alunos consomem o mesmo HLS. Não foram realizados testes de carga.
- Histórico guarda metadados e chat, **não gravações para reprodução posterior**. Segmentos antigos da transmissão são removidos pelo GStreamer até o limite de 12; diretórios de sessões encerradas ficam para diagnóstico e podem ser limpos com o servidor parado.
- Chat e estados usam consulta periódica (4–5 segundos); presença é atualizada a cada 15 segundos.
- Não há matrículas privadas: usuários autenticados podem visualizar as aulas. No cadastro acadêmico, o próprio usuário escolhe o perfil.
- A versão atual do gerenciador de captura usa APIs do Windows; não foi implementada portabilidade Linux/macOS.
- O controle de processo usa Windows Job Object para não deixar captura rodando se o backend cair. Ao encerrar, o processo é terminado, sem produzir uma gravação final.

## Segurança implementada

Consultas parametrizadas, bcrypt, senha fora do código versionado, cookie HttpOnly/SameSite=Strict, expiração de sessão, autorização por papel/propriedade, verificação de Origin nas mutações, limite de tentativas de autenticação e limite de payload. As rotas de mídia também exigem autenticação e validam a chave da sessão da aula; não há exposição do diretório de logs. React escapa as mensagens do chat.

Para publicar na Internet: configurar domínio e HTTPS em proxy reverso, `COOKIE_SECURE=true`, restringir cadastro de professores, usar usuário de banco com privilégios mínimos e avaliar proteção adicional contra abuso, retenção de dados e dimensionamento. Nada foi publicado externamente por este projeto.

## Referências técnicas

- [GStreamer: hlssink2](https://gstreamer.freedesktop.org/documentation/hls/hlssink2.html)
- [GStreamer: instalação e distribuições oficiais](https://gstreamer.freedesktop.org/download/)
- [cpp-httplib](https://github.com/yhirose/cpp-httplib)
- [hls.js](https://github.com/video-dev/hls.js)
