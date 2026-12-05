# Calculadora 3D · Mesa escolar

**Demonstração online:** https://r00mul00.github.io/calculadora-3d/

Uma calculadora científica-básica modelada em 3D no Blender e renderizada na web com Three.js, posicionada sobre uma foto real de uma mesa escolar. As teclas respondem a clique, toque e teclado; o caderno aberto ao lado recebe exercícios e as respostas digitadas, e um lápis e uma borracha 3D podem ser arrastados pela mesa.

![Calculadora 3D sobre a mesa escolar](docs/images/desktop.png)

## Conceito

A proposta é tratar a calculadora como um objeto de verdade, não como uma interface plana. O modelo nasce no Blender como malha poligonal (corpo, teclas, visor e base), é exportado para GLB e carregado no navegador. A cena é montada sobre a fotografia da mesa: cada pixel da imagem tem uma coordenada no mundo 3D, então o caderno, a calculadora e o lápis caem exatamente sobre o tampo da foto.

Três ideias guiam o projeto:

- **Lógica separada da renderização.** A calculadora é uma classe pura (`src/calculator.js`), testável sem navegador. A cena 3D apenas exibe o estado.
- **O objeto responde como objeto.** Teclas afundam com animação de mola, o visor é uma textura de canvas, e o caderno tem páginas que são redesenhadas com os exercícios e as respostas.
- **Ferramentas de papel.** O lápis e a borracha são objetos 3D independentes: o lápis escreve no caderno pelo resultado, e a borracha apaga uma resposta com um movimento de vai e vem.

## Funcionalidades

- Operações: soma, subtração, multiplicação, divisão, porcentagem (`%`), troca de sinal (`±`), apagar dígito (`DEL`) e limpar (`ON/C`).
- Repetição do último operador ao pressionar `=` de novo, como em calculadoras reais.
- Formatação: até 12 dígitos e notação científica acima de 10¹², com erro para divisão por zero e estouro de faixa.
- Caderno 3D com 11 exercícios sorteados. Cada `=` escreve a resposta em vermelho ao lado do exercício, na primeira questão livre.
- `ON/C` limpa as respostas e sorteia uma nova lista de exercícios.
- Lápis e borracha podem ser arrastados com mouse ou toque. O lápis sobe ao ser arrastado e pousa sobre a calculadora se for solto em cima dela.
- Duplo clique (ou duplo toque) no lápis ou na borracha devolve o item ao lugar inicial. Duplo clique com a borracha sobre uma resposta apaga a resposta com um vai e vem de cerca de 0,7 s.
- Entrada por teclado: dígitos, operadores, `Enter` (`=`), `Backspace` (`DEL`), `Escape` ou `Delete` (`ON/C`).

## Stack

| Camada | Tecnologia |
| --- | --- |
| Modelagem 3D | Blender 5.3 (Python headless, `bpy` e `bmesh`) |
| Formato de modelo | glTF binário (`.glb`) |
| Renderização | Three.js 0.187 (ES modules, importmap, sem bundler) |
| Interação | Raycaster, Pointer Events (mouse e toque) |
| Lógica | JavaScript puro (ES2022) |
| Testes | `node:test` (sem dependências extras) |
| Servidor | Node.js, servidor estático sem dependências |

## Arquitetura

```mermaid
flowchart LR
  subgraph Blender
    G1[generate_calculator.py]
    G2[generate_notebook.py]
    G3[generate_school_supplies.py]
  end
  G1 --> M1[(calculator.glb)]
  G2 --> M2[(notebook.glb)]
  G3 --> M3[(pencil.glb / eraser.glb)]

  subgraph Navegador
    MAIN[main.js] --> SCENE[scene.js]
    MAIN --> INT[interaction.js]
    MAIN --> DRAG[draggable.js]
    MAIN --> CALC[calculator.js]
    SCENE --> LCD[lcd.js]
    SCENE --> EX[exercises.js]
    INT --> KEYPAD[keypad.js]
  end

  M1 & M2 & M3 --> SCENE
```

A arquitetura completa, com fluxo de dados, decisões e o mapeamento entre imagem e mundo 3D, está em [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Estrutura do projeto

```
blender/            scripts que geram os modelos 3D (bpy)
models/             modelos GLB exportados (calculadora, caderno, lápis, borracha)
assets/             foto de fundo da mesa
src/
  calculator.js     lógica pura da calculadora
  keypad.js         definição das teclas e mapeamento do teclado
  scene.js          cena Three.js, caderno, páginas e posicionamento
  interaction.js    clique, toque, teclado e animação das teclas
  draggable.js      arrasto e duplo toque do lápis e da borracha
  lcd.js            visor em textura de canvas
  exercises.js      geração dos exercícios
  main.js           ponto de entrada: liga tudo
  styles.css        layout da página
tests/              testes unitários da lógica
docs/               documentação e imagens
server.js           servidor estático local
```

## Como executar

A versão online não precisa de instalação. Para rodar localmente, use Node.js 18 ou superior (testado com Node 26):

```bash
npm start
```

Abra `http://localhost:8080` no navegador. O Three.js é carregado de um CDN (jsDelivr), então é preciso de conexão com a internet.

## Testes

```bash
npm test
```

Os testes cobrem a lógica da calculadora: operações, precisão, formatação, erros de divisão por zero e de estouro, troca de sinal, repetição do `=` e teclas desconhecidas.

## Regenerar os modelos 3D

Os GLBs já estão versionados em `models/`. Para gerá-los de novo, é preciso o [Blender 5.3](https://www.blender.org/) no PATH:

```bash
blender -b --factory-startup --python blender/generate_calculator.py -- models/calculator.glb
blender -b --factory-startup --python blender/generate_notebook.py -- models/notebook.glb
blender -b --factory-startup --python blender/generate_school_supplies.py -- models
```

## Decisões de projeto

- **Sem bundler.** Os módulos são ES modules carregados por importmap. O projeto tem uma dependência de runtime (`three`) e o servidor local é um arquivo só.
- **Fundo como referência.** A foto da mesa define a escala e a posição de tudo: `imageToWorld` converte pixels da imagem em coordenadas do mundo, e a câmera ortográfica de topo enxerga exatamente o recorte da foto.
- **Páginas e visor são texturas de canvas.** Os exercícios e as respostas são desenhados em um canvas 2D e aplicados ao material das páginas, então escrever uma resposta é redesenhar uma textura.
- **Pointer Events.** Um único caminho de entrada cobre mouse, caneta e toque.

## Limitações conhecidas

- O layout é pensado para tela de notebook e desktop. Em celular e tablet em pé a foto é cortada para cobrir a tela, então o conteúdo pode ficar pequeno ou ser cortado nas laterais.
- Não há persistência: as respostas e a posição do lápis e da borracha são perdidas ao recarregar a página.
- A calculadora não tem funções científicas (raiz, potência, memória).

## Licença

Sem licença definida. O projeto é privado e não pode ser usado, copiado ou redistribuído sem autorização do autor.
