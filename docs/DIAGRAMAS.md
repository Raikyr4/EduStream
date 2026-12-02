# Diagramas UML — EduStream

Descrição estrutural (implantação e classes) e comportamental (sequência e estados) do sistema. Os diagramas estão em Mermaid: o GitHub e o VS Code os desenham, e o [Mermaid Live Editor](https://mermaid.live) exporta SVG/PNG para o artigo. A correspondência com o diagrama original está em [ARQUITETURA.md](ARQUITETURA.md).

## 1. Implantação (estrutural)

Os números seguem a ordem de uma aula; em azul, o caminho da mídia. O Transmissor sempre abre as conexões a partir do computador do professor, o que atravessa NAT sem abrir portas nele.

![Diagrama de implantação](img/implantacao.svg)

## 2. Classes (estrutural)

Módulos do servidor e o Transmissor, só com as operações principais.

```mermaid
classDiagram
  direction TB
  class Auth {
    +login()
    +user()
  }
  class Lessons {
    +create()
    +get()
    +send()
  }
  class Transmitters {
    +claim()
    +enqueue()
    +poll()
  }
  class Streaming {
    +start()
    +stop()
  }
  class Database {
    +query()
  }
  class ChildProcess {
    +start()
    +terminate()
  }
  class Transmitter {
    +pair()
    +start()
    +stop()
  }
  Auth --> Database
  Lessons --> Database
  Transmitters --> Database
  Streaming --> Database
  Streaming *-- ChildProcess : ingestão
  Transmitter *-- ChildProcess : captura
  Transmitter ..> Transmitters : HTTPS
```

## 3. Sequência: vincular o Transmissor (comportamental)

Feito uma vez por computador.

```mermaid
sequenceDiagram
  actor P as Professor
  participant T as Transmissor
  participant S as Servidor
  participant W as Portal
  P->>T: gerar código
  T->>S: registrar computador
  S-->>T: código + credencial
  P->>W: digitar código
  W->>S: vincular à conta
  loop a cada 1 s
    T->>S: há comando?
  end
```

## 4. Sequência: aula ao vivo (comportamental)

```mermaid
sequenceDiagram
  actor P as Professor
  participant S as Servidor
  participant T as Transmissor
  actor A as Aluno
  P->>S: iniciar transmissão
  T->>S: busca comando
  S-->>T: porta e senha SRT
  Note over S: starting
  T->>S: vídeo e áudio (SRT)
  Note over S: live
  A->>S: assistir
  S-->>A: segmentos HLS
  P->>S: encerrar transmissão
  T->>S: busca comando e para
  Note over S: ended
```

## 5. Estados da aula (comportamental)

```mermaid
stateDiagram-v2
  direction LR
  [*] --> ready
  ready --> starting: iniciar
  starting --> live: mídia chegou
  starting --> failed: sem mídia
  live --> failed: fluxo parou
  failed --> starting: tentar de novo
  live --> ended: encerrar
  ended --> [*]
```

`starting` e `failed` também podem ir direto para `ended` quando o professor encerra. Os limites são de 30 s para a primeira mídia e de 10 s de fluxo parado.
