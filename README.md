# EduStream

Plataforma de aulas ao vivo baseada no diagrama fornecido. **Monólito modular em C++17**, frontend **React**, captura/processamento **GStreamer** e persistência **PostgreSQL** no schema `edustream`.

## Especificação e documentação do projeto

A [especificação completa](docs/ESPECIFICACAO.md) distingue o que veio da imagem, das instruções do usuário, de inferências técnicas e de funcionalidades acrescentadas na implementação.

- [Requisitos funcionais e não funcionais](docs/REQUISITOS.md): fontes, atores, critérios de aceitação, regras de negócio, estados e limites.
- [Decisões de implementação](docs/DECISOES.md): contexto, justificativa e consequências das 22 decisões registradas.
- [Todas as funcionalidades](docs/FUNCIONALIDADES.md): telas, permissões, fluxos de uso, campos, dados persistidos e operação.
- [Matriz de rastreabilidade](docs/RASTREABILIDADE.md): diagrama → requisitos → decisões → código → validação.
- [Arquitetura](docs/ARQUITETURA.md), [API](docs/API.md) e [validação realizada](docs/VALIDACAO.md).

## Executar nesta máquina

O ambiente local, o arquivo `back/.env` e o executável já foram preparados. Na pasta do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

Acesse **http://localhost:8080**. Se o servidor já estiver em execução, basta abrir esse endereço.

1. Clique em **Criar uma conta**, escolha **Sou professor** e cadastre-se.
2. Clique em **Nova aula**, preencha título/disciplinas e crie a sala.
3. Selecione **Vídeo e áudio de teste** e clique em **Iniciar transmissão**. Aguarde a preparação da mídia.
4. Abra uma janela anônima ou outro navegador, crie uma conta de **aluno** e entre na aula ao vivo. Use **Ativar som** para ouvir.
5. Envie uma mensagem no chat; no professor, clique em **Encerrar aula** ao terminar.

Para usar dispositivos reais, escolha **Câmera + microfone do servidor**. São os dispositivos padrão do computador onde o executável C++ roda. Feche programas que estejam ocupando a câmera e habilite o acesso de aplicativos desktop à câmera/microfone nas configurações do Windows. A captura só começa ao clicar em iniciar.

## Organização

```text
back/
  src/           módulos C++: HTTP, autenticação, aulas, streaming, banco
  migrations/    schema e tabelas idempotentes
  vendor/        cpp-httplib e nlohmann/json
  runtime/       mídia temporária e logs (ignorados no Git)
  .env           credenciais locais (ignorado no Git)
front/
  src/           React, player HLS, painel, sala, chat e estilos
scripts/         preparação, build, início e parada
tests/           testes reais da API, PostgreSQL e transmissão
docs/            análise do diagrama, arquitetura e API
.tools/          compilador e GStreamer locais (ignorados no Git)
```

## Compilar novamente

Encerre o servidor antes de substituir o executável:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\build.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1 -Background
```

`stop.ps1` gerencia o processo criado com `-Background`. Se iniciou no terminal, use Ctrl+C. Logs do modo background: `back/runtime/server.log` e `server-error.log`.

Em uma nova máquina Windows x64, instale Node.js 22+, Python 3.13 e PostgreSQL 17. Execute `scripts/setup.ps1` e depois `scripts/build.ps1`. O setup baixa LLVM-MinGW e o bundle oficial do GStreamer para `.tools`, sem trocar o compilador global. A senha do PostgreSQL é solicitada apenas quando `back/.env` não existe. Para outro caminho do PostgreSQL, configure `POSTGRES_HOME`. Há também `back/CMakeLists.txt` para compilação via CMake com toolchain Windows adequado.

## Banco de dados

Usa a instância local do PostgreSQL, banco `postgres` e schema **`edustream`**. A aplicação cria somente suas tabelas e índices; solicita `pgcrypto` se ainda não estiver instalado. As configurações estão em `back/.env`; não envie esse arquivo para repositórios. `back/.env.example` documenta as variáveis sem credenciais. O conteúdo de outros schemas não é alterado.

## Desenvolvimento

Com o backend rodando:

```powershell
cd front
npm ci
npm run dev
```

Abra `http://localhost:5173`. O Vite encaminha `/api` e `/media` para o C++ preservando a origem. Na versão compilada, o próprio C++ serve o frontend: um único servidor HTTP e uma única porta.

## Testes

```powershell
python tests/integration.py
cd front
npm run test:e2e
```

Os testes de API exercitam autenticação, validação, autorização, isolamento entre professores, presença, chat, mídia HLS real, encerramento e revogação de sessão. Usam fontes sintéticas e removem seus registros de teste. Os testes de navegador usam Chrome instalado, duas sessões independentes e viewport móvel. Não execute os testes durante uma aula: a máquina suporta uma captura simultânea.

## Acesso por outro computador

Na mesma rede, use `http://IP-DO-PROFESSOR:8080`. O backend escuta em `0.0.0.0`; o Firewall do Windows e a rede precisam permitir a porta. Copie o link usando esse endereço de rede, pois `localhost` identifica a própria máquina de quem abre. Não foi configurada publicação na Internet; acesso externo exige domínio/roteamento e HTTPS.

## Escopo

Inclui contas professor/aluno, painel, busca/filtros, salas, controle de transmissão, HLS, chat, presença e histórico. Uma captura simultânea; múltiplos espectadores. Histórico não é gravação de vídeo. HLS tem atraso de alguns segundos. Seleção de dispositivo individual e captura remota no navegador não fazem parte desta versão.

Veja [a análise do diagrama e as decisões](docs/ARQUITETURA.md) e [a documentação da API](docs/API.md).
