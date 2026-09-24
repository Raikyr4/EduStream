# Validação realizada

A [matriz de rastreabilidade](RASTREABILIDADE.md) relaciona cada requisito às evidências disponíveis, distinguindo teste executado, inspeção de código e validação pendente. A lista abaixo registra a validação da implementação; a revisão documental posterior não alterou nem executou novamente a aplicação.

Ambiente: Windows x64, LLVM-MinGW (C++17), Node.js 22.14, PostgreSQL 17.4, GStreamer 1.28.7 e Google Chrome local.

- Backend compilado com sucesso; frontend compilado para produção.
- `python tests/integration.py`: 5 testes aprovados, cobrindo autenticação, validação, rejeição de origem externa, permissões, propriedade das aulas, geração/distribuição de mídia real, presença, chat, encerramento e logout.
- `npm run test:e2e`: fluxo completo aprovado no Chrome com professor e aluno em contextos independentes. Cadastro e criação de sala pela interface, início, vídeo avançando no player, resolução 1280×720, ativação de som, mensagem recebida pelo professor e encerramento refletido no aluno.
- Layout móvel em 390×844 validado sem transbordamento horizontal; captura das telas em `tests/artifacts/`.
- `gst-discoverer-1.0`: segmento produzido contém vídeo H.264 Constrained Baseline, 1280×720, 30 fps, e áudio MPEG-4 AAC, 44,1 kHz.
- Dependências npm: auditoria sem vulnerabilidades reportadas no momento da instalação.

Os registros de contas/aulas usados pelos testes são removidos ao final. As imagens de validação mostram dados temporários de teste, não conteúdo inicial da plataforma.

## Não verificado

Captura física de câmera/microfone, dispositivos específicos, Safari/Firefox, acesso de outra máquina, exposição à Internet e testes de carga. Os testes utilizaram `videotestsrc` + `audiotestsrc`: geração real de mídia, sem usar câmera ou microfone. O volume audível de um dispositivo físico não é verificado pelo teste automatizado.
