# EduStream — especificação do projeto

Versão documental: 1.0 · Data: 24/09/2026 · Referência: MVP implementado neste repositório.

Este conjunto documenta a interpretação da imagem **“EduStream — Arquitetura do MVP”**, as instruções textuais do solicitante e as decisões usadas para construir a aplicação. É uma especificação retrospectiva: descreve o produto existente e explicita as escolhas adicionais. Não representa uma lista de requisitos integralmente fornecida ou formalmente aprovada pelo solicitante.

## Documentos e ordem de leitura

| Documento | Conteúdo |
|---|---|
| [Requisitos](REQUISITOS.md) | Fontes, atores, 27 requisitos funcionais, 25 requisitos não funcionais, critérios de aceitação e regras de negócio |
| [Decisões](DECISOES.md) | 22 registros de decisões: contexto, solução, justificativa e consequências |
| [Funcionalidades](FUNCIONALIDADES.md) | Manual de todas as telas, ações, permissões, fluxos, campos e dados persistidos |
| [Rastreabilidade](RASTREABILIDADE.md) | Relação entre diagrama, requisitos, decisões, código e evidências de teste |
| [Arquitetura](ARQUITETURA.md) | Visão técnica dos módulos e da circulação da mídia |
| [API](API.md) | Contrato das rotas HTTP |
| [Validação](VALIDACAO.md) | Testes executados e limites da validação |
| [README](../README.md) | Instalação, execução e uso inicial |

## Objetivo e fronteira do sistema

Permitir que um professor transmita uma aula com áudio e vídeo e que alunos a acompanhem em seus navegadores. O professor controla o começo e o encerramento da transmissão. A aplicação processa as fontes de mídia, distribui o fluxo pela rede e oferece sua reprodução ao aluno.

O MVP desenvolvido acrescenta identificação de usuários, organização de salas, chat, presença e histórico de metadados. Esses recursos apoiam a experiência, mas **não aparecem no diagrama**.

Na implantação escolhida, o computador do professor também executa o servidor C++ e seu processo de captura GStreamer. Os alunos executam apenas o frontend no navegador. O desenho original apresenta o serviço de streaming como uma fronteira lógica separada; a implementação reuniu essa responsabilidade no backend para atender ao monólito solicitado. Não existe, nesta versão, envio da câmera do navegador de um professor remoto a um servidor central.

## Convenção de origem

| Marca | Significado |
|---|---|
| **D** | Expresso na imagem: ator, componente, seta ou rótulo |
| **U** | Instrução textual do usuário, fora da imagem |
| **I** | Inferência técnica para tornar o fluxo da imagem executável |
| **A** | Acréscimo ou decisão de implementação, sem exigência explícita na imagem |

Um requisito pode combinar origens: por exemplo, iniciar uma aula é **D**, mas exigir login e ser proprietário da sala é **A**. Valores como 720p, 30 fps, 20 segundos e 12 horas são decisões da aplicação, não números extraídos do desenho.

## O que não é possível concluir somente pela imagem

O diagrama não especifica protocolo de transporte, codec, resolução, taxa de quadros, latência máxima, número de espectadores, duração da aula, segurança, banco, login, matrícula, chat, gravação, acessibilidade ou disponibilidade. Ele também não comprova que o serviço de streaming precise ser um processo ou máquina independente.

“Rede / Internet” expressa o caminho pretendido para a comunicação. Não significa que a implantação entregue esteja publicada na Internet, com domínio, HTTPS, firewall ou roteamento já configurados.

## Estado da entrega

A aplicação foi implementada e o fluxo local com mídia sintética foi testado. A captura física está codificada, mas câmera e microfone reais não foram validados. O acesso de outro computador, compatibilidade com outros navegadores e capacidade sob carga também não foram aferidos. Os documentos usam **implementado**, **verificado por teste** e **pendente de validação** como afirmações distintas.
