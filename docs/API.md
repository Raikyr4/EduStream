# API — mesma origem do frontend

As rotas da API usam JSON; `/media` devolve playlist ou segmentos. Erros tratados pela aplicação retornam `{ "error": "mensagem" }`; rejeições geradas pela biblioteca HTTP, como excesso de payload, podem usar outro corpo. IDs e contadores são strings, preservando a precisão de BIGINT. O adaptador do banco também serializa outros valores não nulos como strings. Rotas protegidas respondem 401 sem cookie de sessão.

Veja [requisitos](REQUISITOS.md), [regras de campos](FUNCIONALIDADES.md) e [rastreabilidade](RASTREABILIDADE.md) para permissões, critérios de aceitação e cobertura real de testes. Os limites de texto no C++ são medidos em bytes UTF-8.

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/register` | `{name,email,password,role}`; role `teacher` ou `student`; cria sessão |
| POST | `/api/auth/login` | `{email,password}`; cria sessão |
| GET | `/api/auth/me` | Usuário autenticado |
| POST | `/api/auth/logout` | Revoga sessão |
| GET | `/api/health` | Banco e disponibilidade do executável GStreamer |
| GET | `/api/lessons` | Até 200 aulas, ao vivo primeiro |
| POST | `/api/lessons` | Professor: `{title,subject,description}` |
| GET | `/api/lessons/:id` | Detalhes e presença |
| POST | `/api/lessons/:id/start` | Professor proprietário: `{source:"test"}` ou `{source:"camera"}` |
| POST | `/api/lessons/:id/stop` | Professor proprietário: encerra |
| POST | `/api/lessons/:id/heartbeat` | Atualiza presença do aluno, somente ao vivo |
| GET | `/api/lessons/:id/messages` | Últimas 100 mensagens em ordem cronológica |
| POST | `/api/lessons/:id/messages` | `{body}` de 1 a 1.000 bytes UTF-8, somente ao vivo |
| GET | `/media/:id/:stream_key/index.m3u8` | Playlist HLS autenticada |
| GET | `/media/:id/:stream_key/segment00000.ts` | Segmento MPEG-TS autenticado |

O início aguarda a primeira playlist por até 20 segundos. Em falha, responde 503 com orientação e caminho do log; em conflito responde 409. O status de disponibilidade de GStreamer verifica a existência do executável; a inicialização real confirma também os plugins e o acesso aos dispositivos.
