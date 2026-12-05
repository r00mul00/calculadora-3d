# Arquitetura

Este documento descreve como o projeto é dividido, como os dados fluem entre as partes e por que as decisões principais foram tomadas. Para o conceito e como executar, veja o [README](../README.md).

## Visão geral em camadas

O sistema tem três camadas que se comunicam em um único sentido:

| Camada | Arquivos | Responsabilidade | Depende de |
| --- | --- | --- | --- |
| Domínio | `calculator.js`, `exercises.js`, `keypad.js` | Regras da calculadora, geração de exercícios, definição das teclas | nada |
| Apresentação | `scene.js`, `lcd.js` | Cena Three.js, caderno, visor, posicionamento | domínio (somente leitura), Three.js |
| Entrada | `interaction.js`, `draggable.js` | Raycast, clique, toque, teclado, arrasto | apresentação (câmera, objetos), domínio |

`main.js` é o único arquivo que conhece as três. Ele cria a calculadora, cria a cena, liga a entrada aos dois e roda o laço de renderização.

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
- **`generateExercises`** sorteia uma lista de exercícios a cada chamada. Ela é usada na criação da cena e a cada `ON/C`.
- **`KEYS` e `KEYBOARD_MAP`** (`src/keypad.js`) são a fonte única de verdade sobre as teclas: o identificador de cada uma, o tipo (`digit`, `op` ou `fn`), o rótulo e o atalho de teclado.

### Apresentação

- **`createCalculatorScene(canvas)`** (`src/scene.js`) carrega os quatro GLBs, monta a cena e devolve uma API pequena: `keys`, `lcd`, `writeAnswer`, `clearAnswers`, `eraseAnswerAt`, `supplies`, `moveSupply`, `resetSupply`, `setSupplyLifted`, `setKeyDepth`, `setHovered` e `resize`. Quem usa a cena não precisa saber de câmeras, materiais ou texturas.
- **`Lcd`** (`src/lcd.js`) desenha o visor em um canvas 1024×512 e envia a textura ao material. O visor é redesenhado a cada tecla pressionada.
- **`createPageTexture`** cria uma textura de página do caderno. `drawPage` redesenha a página inteira com os exercícios e as respostas e devolve, para cada resposta, a área ocupada em pixels da textura. Essas áreas são usadas pela borracha.

### Entrada

- **`createInteraction`** (`src/interaction.js`) faz raycast no clique e no toque para descobrir a tecla sob o ponteiro, anima o afundamento da tecla com uma mola e toca um som sintetizado com Web Audio. Também escuta o teclado físico.
- **`createDraggable`** (`src/draggable.js`) deixa um objeto 3D arrastável. O arrasto projeta o ponteiro em um plano horizontal na altura do caderno e chama `onMove`. Um duplo toque chama `onReturnHome`. Os avisos `onDragStart` e `onDragEnd` levantam e soltam o objeto.

A ordem de registro importa: o arrasto do lápis e da borracha é criado antes da entrada das teclas, e chama `stopImmediatePropagation` ao acertar um objeto. Assim, um toque no lápis perto da calculadora não aciona uma tecla.

## Fluxos de dados

### Pressionar uma tecla

```mermaid
sequenceDiagram
  participant U as Usuário
  participant I as interaction.js
  participant M as main.js
  participant C as Calculator
  participant S as scene.js

  U->>I: pointerdown na tecla (ou tecla do teclado)
  I->>I: raycast → keyId, anima a mola
  I->>M: onPress(keyId)
  M->>C: press(keyId)
  alt key_equal com operação pendente
    M->>S: writeAnswer(texto)
    S->>S: redesenha página esquerda
  end
  alt key_clear
    M->>S: clearAnswers()
    S->>S: novos exercícios e página limpa
  end
  M->>S: lcd.render(estado)
```

### Arrastar e apagar com a borracha

1. O `createDraggable` recebe o `pointerdown` sobre a borracha e chama `onDragStart`, que levanta o item (`setSupplyLifted`).
2. Em cada `pointermove`, o ponteiro é projetado no plano de arrasto. `moveSupply` guarda o deslocamento em relação ao centro da mesa.
3. Ao soltar, `setSupplyLifted(false)` desce o item. Se ele estiver sobre o corpo da calculadora, `applySupplyPlacement` mantém o item apoiado no topo dela.
4. Um duplo toque chama `onReturnHome`. Se a borracha estiver sobre uma resposta, `eraseAnswerAt` converte a posição do item para pixels da textura da página, encontra a resposta correspondente e inicia o vai e vem. A resposta só é removida no fim da animação.

## Mapeamento entre imagem e mundo 3D

A foto da mesa (`assets/background.png`, 1537×1023 px) é a referência de tudo. O mapeamento é feito em três partes.

**Coordenadas.** `imageToWorld(px, py)` converte um pixel da foto em um ponto do mundo com origem no centro da imagem: `x = px − largura/2`, `z = py − altura/2`. Com isso, `DESK_CENTER_PX` (o centro do tampo, em pixels) vira a origem local do caderno e dos objetos sobre ele.

**Escala.** `PX_PER_METER = 1400` define que um metro real corresponde a 1400 unidades do mundo. Os modelos GLB são exportados em metros pelo Blender, e cada grupo da cena recebe essa escala. O caderno tem escala extra de 1.4 para ficar proporcional à mesa.

**Câmera e fundo.** A câmera é perspectiva com campo de visão calculado para ver exatamente a altura da imagem visível: `fov = 2·atan((alturaVisível/2) / alturaDaCâmera)`. O fundo é um `<img>` posicionado por CSS com a mesma escala (`s = max(largura/1537, altura/1023)`), então um pixel da foto cai sobre o mesmo ponto do mundo em qualquer tamanho de janela. `resize` recalcula tudo.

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

## Limitações e próximos passos

- A posição do lápis e da borracha e as respostas não são persistidas. Recarregar a página restaura o estado inicial.
- O layout foi pensado para tela de notebook e desktop. Em telas estreitas a foto é cortada para cobrir a janela.
- A lógica de posicionamento de lápis e borracha está em `scene.js` (`applySupplyPlacement`). Se o número de itens crescer, vale extrair um módulo próprio para a parte de "itens sobre a mesa".
