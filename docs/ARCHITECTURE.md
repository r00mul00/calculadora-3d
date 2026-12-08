# Arquitetura

Este documento descreve como o projeto é dividido, como os dados fluem entre as partes e por que as decisões principais foram tomadas. Para o conceito e como executar, veja o [README](../README.md).

## Visão geral em camadas

O sistema tem três camadas que se comunicam em um único sentido:

| Camada | Arquivos | Responsabilidade | Depende de |
| --- | --- | --- | --- |
| Domínio | `calculator.js`, `exercises.js`, `keypad.js`, `history.js`, `quiz.js`, `layout.js` | Regras da calculadora, exercícios com valor esperado, teclas, histórico e persistência, correção e placar, enquadramento responsivo | nada (o armazenamento é injetado) |
| Apresentação | `scene.js`, `lcd.js` | Cena Three.js, caderno com ✓/✕, visor, vistas de câmera | domínio (somente leitura), Three.js |
| Interface (DOM) | `ui/hud.js`, `ui/history-panel.js` | Cartão do exercício, placar, seletor de vistas, avisos, painel do histórico | domínio (`HistoryStore`) |
| Entrada | `interaction.js`, `draggable.js` | Raycast, clique, toque, teclado, arrasto | apresentação (câmera, objetos), domínio |

`main.js` é o único arquivo que conhece todas. Ele cria a calculadora, o histórico, a sessão de exercícios, a cena e a interface, liga a entrada a eles, mede os painéis para o enquadramento e roda o laço de renderização.

A regra mais importante é que o domínio não importa nada do navegador ou do Three.js. Isso permite testar a lógica com `node --test` e trocar a renderização sem tocar nas regras.

## Componentes

```mermaid
flowchart TB
  MAIN[main.js<br/>ponto de entrada]

  subgraph Dominio
    CALC[calculator.js<br/>Calculator]
    EXER[exercises.js<br/>generateExercises]
    KEYP[keypad.js<br/>KEYS, KEYBOARD_MAP]
  end

  subgraph Apresentacao
    SCENE[scene.js<br/>createCalculatorScene]
    LCD[lcd.js<br/>Lcd]
    PAGE[createPageTexture<br/>drawPage]
  end

  subgraph Entrada
    INT[interaction.js<br/>createInteraction]
    DRAG[draggable.js<br/>createDraggable]
  end

  MAIN --> CALC
  MAIN --> SCENE
  MAIN --> INT
  MAIN --> DRAG
  SCENE --> LCD
  SCENE --> PAGE
  SCENE --> EXER
  INT --> KEYP
  SCENE --> KEYP
  PAGE --> EXER
```

### Domínio

- **`Calculator`** (`src/calculator.js`) recebe identificadores de tecla (`key_add`, `key_equal`…) em `press(keyId)` e mantém um estado simples: `text`, `operator`, `error`. Não há nada de visual ali.
- **`formatNumber` e `roundResult`** convertem números em texto respeitando o limite de 12 dígitos, a notação científica e a faixa máxima de 10⁹⁹. Divisão por zero e estouro lançam erros tipados (`DivisionByZeroError`, `OverflowError`), que o `Calculator` converte no estado `Erro`.
- **`generateExercises`** sorteia uma lista de exercícios a cada chamada. Ela é usada ao iniciar e a cada toque no botão **Nova folha** (o `ON/C` limpa só a calculadora).
- **`KEYS` e `KEYBOARD_MAP`** (`src/keypad.js`) são a fonte única de verdade sobre as teclas: o identificador de cada uma, o tipo (`digit`, `op` ou `fn`), o rótulo e o atalho de teclado.

### Apresentação

- **`createCalculatorScene(canvas)`** (`src/scene.js`) carrega os quatro GLBs, monta a cena e devolve uma API pequena: `keys`, `lcd`, `writeAnswer`, `clearAnswers`, `eraseAnswerAt`, `supplies`, `moveSupply`, `resetSupply`, `setSupplyLifted`, `setKeyDepth`, `setHovered` e `resize`. Quem usa a cena não precisa saber de câmeras, materiais ou texturas.
- **`Lcd`** (`src/lcd.js`) desenha o visor em um canvas 1024×512 e envia a textura ao material. O visor é redesenhado a cada tecla pressionada.
- **`createPageTexture`** cria uma textura de página do caderno. `drawPage` redesenha a página inteira com os exercícios e as respostas e devolve, para cada resposta, a área ocupada em pixels da textura. Essas áreas são usadas pela borracha.

### Entrada

- **`createInteraction`** (`src/interaction.js`) faz raycast no clique e no toque para descobrir a tecla sob o ponteiro, anima o afundamento da tecla com uma mola e toca um som sintetizado com Web Audio. Também escuta o teclado físico.
- **`createDraggable`** (`src/draggable.js`) deixa um objeto 3D arrastável. O arrasto projeta o ponteiro em um plano horizontal na altura do caderno e chama `onMove`. Um duplo toque chama `onReturnHome`. Os avisos `onDragStart` e `onDragEnd` levantam e soltam o objeto.

A ordem de registro importa: o arrasto do lápis e da borracha é criado antes da entrada das teclas, e chama `stopImmediatePropagation` ao acertar um objeto. Assim, um toque no lápis perto da calculadora não aciona uma tecla.

### Histórico, correção e layout (domínio)

- **`Calculator.lastCalculation`**: cada `=` que conclui uma conta incrementa `calculationCount` e produz um registro `{ seq, a, operator, b, result, text, error, repeat, percent }`. `loadValue` e `loadExpression` restauram um resultado ou uma conta vindos do histórico.
- **`HistoryStore`** (`src/history.js`) converte esses registros em entradas com expressão, resultado, data, horário e tipo, e as grava no armazenamento recebido no construtor (`localStorage` no navegador, um `Map` nos testes). Ele valida tudo o que lê, ignora duplicados pelo `seq` e por uma janela de 400 ms, respeita o limite e avisa os ouvintes a cada mudança.
- **`ExerciseSession`** (`src/quiz.js`) guarda, por exercício, a resposta, o status (`pending`, `correct`, `incorrect`), as tentativas e se o acerto já foi creditado. `submit(texto)` devolve `correct`, `incorrect`, `duplicate`, `complete` ou `invalid`. `view()` entrega à cena o que desenhar.
- **`computeFraming`** (`src/layout.js`) recebe o tamanho do palco, a vista, as caixas dos objetos (medidas dos GLBs, em pixels da foto) e os retângulos ocupados pelos painéis, e devolve `{ cx, cy, scale }`. Câmera e fundo usam esse mesmo enquadramento. `chooseDefaultView` escolhe a vista inicial pelo tamanho das teclas.

## Fluxos de dados

### Pressionar uma tecla

```mermaid
sequenceDiagram
  participant U as Usuário
  participant I as interaction.js
  participant M as main.js
  participant C as Calculator
  participant S as scene.js
  participant H as history.js
  participant Q as quiz.js
  participant U as ui/

  U->>I: pointerdown na tecla (ou tecla do teclado)
  I->>I: raycast → keyId, anima a mola
  I->>M: onPress(keyId)
  M->>C: press(keyId)
  alt = concluiu uma conta (calculationCount mudou)
    M->>H: add(lastCalculation)
    H->>H: valida, evita duplicado, grava no localStorage
    alt conta nova (não é repetição do =)
      M->>Q: submit(texto do visor)
      Q-->>M: correct / incorrect / duplicate / complete
      M->>S: renderSheet(view, animateIndex)
      S->>S: desenha resposta e anima ✓ ou ✕
      M->>U: placar e aviso "Resposta correta!" / "Resposta incorreta!"
    end
  end
  M->>S: lcd.render(estado)
```

O `ON/C` só passa pelo `Calculator.reset()`. Os exercícios mudam por outro caminho: o botão **Nova folha** (`ui/hud.js`) chama `newSheet()` no `main.js`, que cria uma nova `ExerciseSession(generateExercises())` e redesenha a página. Com respostas na folha atual, o botão pede um segundo toque antes.

(`H` = `HistoryStore`, `Q` = `ExerciseSession`, `U` = interface em `ui/`.)

### Redimensionar a tela

1. O `ResizeObserver` observa o palco, os cartões e o painel do histórico.
2. `main.js` mede os elementos marcados com `data-obstacle` (e a folha do histórico, se estiver aberta) e chama `scene.resize(largura, altura, obstáculos)`.
3. A cena ajusta o canvas e aplica `computeFraming`. Se houver uma transição de vista em andamento, o destino é recalculado a cada quadro, então redimensionar no meio da transição não a interrompe.
4. Se o usuário ainda não escolheu uma vista, `chooseDefaultView` pode trocar a vista (ao girar o celular, por exemplo). Contas em andamento não são afetadas: a calculadora não sabe nada do layout.

### Arrastar e apagar com a borracha

1. O `createDraggable` recebe o `pointerdown` sobre a borracha e chama `onDragStart`, que levanta o item (`setSupplyLifted`).
2. Em cada `pointermove`, o ponteiro é projetado no plano de arrasto. `moveSupply` guarda o deslocamento em relação ao centro da mesa.
3. Ao soltar, `setSupplyLifted(false)` desce o item. Se ele estiver sobre o corpo da calculadora, `applySupplyPlacement` mantém o item apoiado no topo dela.
4. Um duplo toque chama `onReturnHome`. Se a borracha estiver sobre uma resposta (ou sobre o ✓/✕ dela), `eraseAnswerAt` converte a posição do item para pixels da textura da página, encontra a resposta correspondente e inicia o vai e vem. No fim da animação, o `main.js` chama `session.erase(índice)`, que reabre o exercício sem creditar de novo um acerto já contado, e a página é redesenhada.

## Mapeamento entre imagem e mundo 3D

A foto da mesa (`assets/background.png`, 1537×1023 px) é a referência de tudo. O mapeamento é feito em três partes.

**Coordenadas.** `imageToWorld(px, py)` converte um pixel da foto em um ponto do mundo com origem no centro da imagem: `x = px − largura/2`, `z = py − altura/2`. Com isso, `DESK_CENTER_PX` (o centro do tampo, em pixels) vira a origem local do caderno e dos objetos sobre ele.

**Escala.** `PX_PER_METER = 1400` define que um metro real corresponde a 1400 unidades do mundo. Os modelos GLB são exportados em metros pelo Blender, e cada grupo da cena recebe essa escala. O caderno tem escala extra de 1.4 para ficar proporcional à mesa.

**Câmera e fundo.** A câmera é perspectiva com campo de visão calculado para ver exatamente a altura da imagem visível: `fov = 2·atan((alturaVisível/2) / alturaDaCâmera)`. O enquadramento `{ cx, cy, scale }` de `src/layout.js` define o ponto da foto no centro da tela e a escala. A câmera vai para `(cx, cy)` e o fundo (`<img>`) recebe `transform: translate(...) scale(scale)`, então um pixel da foto cai sobre o mesmo ponto do mundo em qualquer tamanho de janela e em qualquer vista. Na vista Mesa em telas largas, o enquadramento é o original (`s = max(largura/1537, altura/1023)`, com o deslocamento vertical de 60 px). Quando a vista sai dos limites da foto, um degradê no tom do piso (`#backdrop`) preenche as bordas.

## Modelos 3D (pipeline do Blender)

Os scripts em `blender/` rodam em modo headless (`blender -b --factory-startup`) e exportam GLB com `export_yup=True` e `export_apply=True`.

- **`generate_calculator.py`**: corpo com cantos arredondados (bevel), base, pés, visor (`lcd_screen`, material `lcd_display`) e 20 teclas nomeadas `key_*`. O código do JavaScript localiza as teclas pelo nome do objeto.
- **`generate_notebook.py`**: caderno aberto com lombada espiral (16 anéis) e as páginas `page_left` e `page_right`. A face superior de cada página tem UV de 0 a 1, que é o que permite aplicar a textura desenhada pelo canvas. O lado da página é escolhido pela posição da malha, não pelo nome.
- **`generate_school_supplies.py`**: lápis (sextavado, ponta de grafite, virola metálica, borracha na ponta) e borracha rosa com capa azul. Os dois são exportados em GLBs separados.

Os materiais são criados depois de cada `reset_scene()`, porque o reset apaga também os materiais.

## Decisões

| Decisão | Motivo | Alternativa descartada |
| --- | --- | --- |
| Sem bundler, ES modules e importmap | O projeto tem uma dependência de runtime e um servidor de uma página. Menos ferramentas, menos configuração | Vite ou Webpack |
| Lógica da calculadora em classe pura | Testável com `node --test` sem navegador | Lógica dentro da cena |
| Textura de canvas para visor e páginas | Escrever texto em 3D sem fontes em malha. Redesenhar é barato | Texto como geometria |
| Pointer Events | Um caminho de entrada para mouse, caneta e toque | Eventos de mouse e de toque separados |
| Raycast para teclas e para arrasto | O objeto 3D é a fonte de verdade do que foi clicado | Mapas de coordenadas de tela fixas |
| Posições relativas ao centro da mesa | Lápis, borracha e caderno continuam alinhados à foto ao redimensionar | Coordenadas absolutas em pixels |
| Servidor estático sem dependências | Um arquivo só, sem `express` | `express`, `vite preview` |
| Armazenamento injetado no `HistoryStore` | Persistência testável sem navegador, com o mesmo código | Acessar `localStorage` direto |
| Enquadramento como função pura | Responsividade testável em dezenas de tamanhos de tela | Ajustes por media query só no CSS |
| Câmera reenquadrada em vez de UI encolhida | Teclas e caderno mantêm tamanho útil no celular, sem distorcer os modelos | Reduzir a página inteira proporcionalmente |
| Correção no caderno (canvas) + aviso em DOM | O ✓/✕ faz parte da atividade escolar; o aviso garante leitura e acessibilidade | Só um popup |

## Limitações e próximos passos

- A posição do lápis e da borracha, as respostas e o placar não são persistidos (o histórico é). Recarregar a página sorteia uma folha nova.
- A cena é renderizada a cada quadro. Renderizar sob demanda (só quando algo muda) economizaria bateria no celular.
- A lógica de posicionamento de lápis e borracha está em `scene.js` (`applySupplyPlacement`). Se o número de itens crescer, vale extrair um módulo próprio para a parte de "itens sobre a mesa".
