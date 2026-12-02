# EduStream — especificação do projeto

Versão documental: 1.1 · Data: 26/11/2026 · Referência: MVP implementado neste repositório (revisão de aderência ao diagrama: Transmissor no computador do professor, ingestão SRT no serviço de streaming).

Este conjunto documenta a interpretação da imagem **“EduStream — Arquitetura do MVP”**, as instruções textuais do solicitante e as decisões usadas para construir a aplicação. É uma especificação retrospectiva: descreve o produto existente e explicita as escolhas adicionais. Não representa uma lista de requisitos integralmente fornecida ou formalmente aprovada pelo solicitante.

## Documentos e ordem de leitura

| Documento | Conteúdo |
|---|---|
| [Requisitos](REQUISITOS.md) | Fontes, atores, 28 requisitos funcionais, 26 requisitos não funcionais, critérios de aceitação e regras de negócio |
| [Decisões](DECISOES.md) | 26 registros de decisões: contexto, solução, justificativa e consequências |
| [Funcionalidades](FUNCIONALIDADES.md) | Manual de todas as telas, ações, permissões, fluxos, campos e dados persistidos |
| [Rastreabilidade](RASTREABILIDADE.md) | Relação entre diagrama, requisitos, decisões, código e evidências de teste |
| [Arquitetura](ARQUITETURA.md) | Visão técnica dos módulos e da circulação da mídia |
| [Diagramas UML](DIAGRAMAS.md) | Implantação, classes, sequências (vínculo e aula) e estados da aula e do Transmissor |
| [API](API.md) | Contrato das rotas HTTP |
| [Validação](VALIDACAO.md) | Testes executados e limites da validação |
| [README](../README.md) | Instalação, execução e uso inicial |

## Objetivo e fronteira do sistema

Permitir que um professor transmita uma aula com áudio e vídeo e que alunos a acompanhem em seus navegadores. O professor controla o começo e o encerramento da transmissão. A aplicação processa as fontes de mídia, distribui o fluxo pela rede e oferece sua reprodução ao aluno.

O MVP desenvolvido acrescenta identificação de usuários, organização de salas, chat, presença e histórico de metadados. Esses recursos apoiam a experiência, mas **não aparecem no diagrama**.

A implantação segue as três fronteiras do desenho. O **computador do professor** executa a Aplicação EduStream Transmissor (C++) e a pipeline GStreamer que captura webcam e microfone; é nela que o professor inicia e encerra a aula. O **serviço de streaming** é o servidor C++ (monólito modular com API, sinalização, ingestão e banco), que recebe o fluxo multimídia por SRT e o distribui em HLS; pode rodar em outra máquina da rede. O **computador do aluno** executa apenas o Cliente EduStream no navegador. Em uma demonstração, as três partes podem rodar no mesmo computador.

## Convenção de origem

| Marca | Significado |
|---|---|
| **D** | Expresso na imagem: ator, componente, seta ou rótulo |
| **U** | Instrução textual do usuário, fora da imagem |
| **I** | Inferência técnica para tornar o fluxo da imagem executável |
| **A** | Acréscimo ou decisão de implementação, sem exigência explícita na imagem |

Um requisito pode combinar origens: por exemplo, iniciar uma aula é **D**, mas exigir login e ser proprietário da sala é **A**. Valores como 720p, 30 fps, SRT/HLS, 30 segundos e 12 horas são decisões da aplicação, não números extraídos do desenho.

## O que não é possível concluir somente pela imagem

O diagrama não especifica protocolo de transporte, codec, resolução, taxa de quadros, latência máxima, número de espectadores, duração da aula, segurança, banco, login, matrícula, chat, gravação, acessibilidade ou disponibilidade. Ele também não comprova que o serviço de streaming precise ser um processo ou máquina independente.

“Rede / Internet” expressa o caminho pretendido para a comunicação. Não significa que a implantação entregue esteja publicada na Internet, com domínio, HTTPS, firewall ou roteamento já configurados.

## Estado da entrega

A aplicação foi implementada; o caminho transmissor → SRT → servidor → HLS foi verificado com mídia sintética e a detecção da webcam e dos microfones do computador de desenvolvimento foi verificada. A imagem e o áudio da captura física não foram validados automaticamente. O estado de cada teste está em [Validação](VALIDACAO.md). O acesso de outro computador, compatibilidade com outros navegadores e capacidade sob carga também não foram aferidos. Os documentos usam **implementado**, **verificado por teste** e **pendente de validação** como afirmações distintas.
