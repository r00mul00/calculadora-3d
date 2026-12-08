# Calculadora 3D · Mesa escolar

**Demonstração online:** https://r00mul00.github.io/calculadora-3d/

Uma calculadora científica-básica modelada em 3D no Blender e renderizada na web com Three.js, posicionada sobre uma foto real de uma mesa escolar. As teclas respondem a clique, toque e teclado. O caderno aberto ao lado traz exercícios, e cada resposta é corrigida na hora com um ✓ verde ou um ✕ vermelho. Todo cálculo vai para um histórico salvo no navegador, e a cena se reorganiza para funcionar de monitores grandes a celulares. Um lápis e uma borracha 3D podem ser arrastados pela mesa.

![Calculadora 3D sobre a mesa escolar, com exercícios corrigidos com ✓ e ✕, placar e histórico](docs/images/desktop-v2.png)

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
- Caderno 3D com 11 exercícios sorteados. Cada `=` de uma conta nova escreve a resposta em vermelho no exercício atual, destacado com marca-texto, e a corrige na hora (veja [Correção dos exercícios](#correção-dos-exercícios)).
- `ON/C` (ou `Esc`/`Delete`) limpa só a calculadora: visor, operação pendente e erro. Os exercícios, as respostas e o placar continuam.
- O botão **Nova folha**, no cartão do exercício, sorteia novos exercícios e zera o placar. Se a folha atual já tem respostas e não foi concluída, ele pede um segundo toque para confirmar ("Confirmar?"), sem diálogo bloqueante.
- Histórico de cálculos persistente, com reaproveitamento de resultados e de contas (veja [Histórico de cálculos](#histórico-de-cálculos)).
- Layout responsivo com três vistas de câmera: Mesa, Calculadora e Caderno, escolhidas automaticamente conforme a tela (veja [Responsividade](#responsividade)).
- Lápis e borracha podem ser arrastados com mouse ou toque. O lápis sobe ao ser arrastado e pousa sobre a calculadora se for solto em cima dela.
- Duplo clique (ou duplo toque) no lápis ou na borracha devolve o item ao lugar inicial. Duplo clique com a borracha sobre uma resposta apaga a resposta com um vai e vem de cerca de 0,7 s.
- Ao passar o mouse sobre a borracha, uma dica lembra: "Dê um clique duplo em cima da resposta errada para apagar". A dica não aparece em telas de toque.
- Entrada por teclado: dígitos, operadores, `Enter` (`=`), `Backspace` (`DEL`), `Escape` ou `Delete` (`ON/C`).

## Histórico de cálculos

Cada `=` que conclui uma conta é registrado automaticamente, inclusive a repetição do último operador e as divisões por zero (registradas como `Erro`). Cada registro guarda:

- a expressão (`12 + 30`) e o resultado (`42`);
- a data e o horário (`08/12/2026`, `14:03:22`), além do instante exato em milissegundos;
- o tipo de operação: Soma, Subtração, Multiplicação, Divisão ou Porcentagem (quando o segundo operando veio da tecla `%`);
- os operandos e o operador, usados para refazer a conta.

O botão **Histórico** abre o painel. Os registros aparecem do mais recente para o mais antigo, e o painel permite:

- **Usar o resultado:** toque no registro. O número vai para o visor e pode ser usado como operando (`168` → `+ 621 =`). Se houver uma operação pendente, ele vira o segundo operando.
- **Refazer a conta (↻):** monta `a operador b` na calculadora. O `=` conclui a conta, que também vale como resposta no caderno.
- **Excluir (✕)** um registro, ou **Limpar tudo**, que pede um segundo toque para confirmar e não abre diálogo bloqueante.
- **Escolher o limite** de registros guardados (20, 50, 100 ou 200; padrão 50). Os mais antigos são descartados.

Detalhes de funcionamento:

- **Persistência:** o histórico fica no `localStorage`, na chave `calculadora3d:history:v1`, com versão, limite e registros. Ele é gravado a cada mudança e recuperado automaticamente ao abrir ou recarregar a página. Outra aba aberta é sincronizada pelo evento `storage`.
- **Dados inválidos:** ao carregar, registros com formato errado e ids repetidos são descartados, e o resto é mantido. Um conteúdo ilegível é trocado por um histórico vazio. Se a cota estourar, só a metade mais recente é gravada. Se o navegador bloquear o armazenamento (modo privado restrito, por exemplo), o histórico funciona só na sessão e o painel avisa.
- **Duplicados:** o mesmo evento de cálculo nunca é gravado duas vezes, e a mesma conta com o mesmo resultado dentro de 400 ms é ignorada. Segurar Enter não gera registros repetidos, porque a repetição automática do teclado é ignorada para `=` e `ON/C`.
- **Isolamento:** a calculadora não depende do histórico. Uma falha ao gravar é registrada no console e não interrompe a conta.

## Correção dos exercícios

Cada exercício sorteado já tem o valor esperado, calculado com o mesmo arredondamento da calculadora. Quando o `=` conclui uma conta nova, o resultado é enviado ao exercício atual e corrigido automaticamente:

- **Acerto:** um ✓ verde é desenhado à mão no caderno, ao lado da resposta, com um pequeno salto. Aparece o aviso **"Resposta correta!"** e o placar soma um acerto.
- **Erro:** um ✕ vermelho é desenhado com um leve tremor. Aparece o aviso **"Resposta incorreta!"** e o placar soma um erro. O exercício continua aberto para **uma nova tentativa** (2 tentativas por exercício). A nova resposta substitui a errada. Depois da segunda tentativa errada, a folha avança.
- **Mesma resposta de novo:** enviar outra vez uma resposta já tentada naquele exercício (`5` e `5.0` contam como iguais) é recusado com o aviso "Resposta já enviada", sem gastar tentativa nem somar erro.
- **Repetir o `=`:** a repetição do último operador continua funcionando na calculadora e vai para o histórico, mas não envia outra resposta ao caderno. Assim, um `=` a mais não estraga o exercício seguinte.
- **Borracha:** apagar uma resposta com a borracha reabre o exercício. Um acerto já contado não é contado de novo se a resposta for reescrita.
- **Folha completa:** novas contas não pontuam, e o aviso sugere o botão **Nova folha**.

O cartão no canto da tela, exibido em 62,5% do tamanho original para não cobrir a mesa, mostra o exercício atual ("Exercício 3 de 11 · 12 × 4 = ?"), a tentativa em andamento e o placar (✓ acertos, ✕ erros, concluídos/total). Os avisos não bloqueiam a interface: somem sozinhos, ignoram cliques e são anunciados a leitores de tela (`aria-live`).

## Responsividade

A cena continua sendo a mesma mesa 3D. O que muda com a tela é o enquadramento da câmera e a organização dos painéis.

- **Três vistas automáticas:** *Mesa* (tudo), *Calculadora* (aproxima a calculadora) e *Caderno* (aproxima a página de exercícios, legível no celular). A vista é escolhida pelo tamanho da tela e a troca anima a câmera em cerca de 0,5 s.
- **Vista inicial automática:** a vista Mesa é usada quando as teclas ficam grandes o bastante para o tipo de ponteiro (≥ 44 px por coluna no toque, ≥ 26 px no mouse). Senão, a vista inicial é a Calculadora. Em monitores e notebooks a vista Mesa é idêntica ao enquadramento original do projeto.
- **Sem distorção:** câmera e foto de fundo usam o mesmo enquadramento (`src/layout.js`), com uma escala única. O canvas acompanha o tamanho do palco por `ResizeObserver`.
- **Painéis não cobrem o que importa:** os cartões e botões informam a área que ocupam, e a câmera enquadra o objeto na área livre. Quando o histórico abre, a cena se reenquadra no espaço que sobra.

| Tela | Organização |
| --- | --- |
| Monitor e notebook (≥ 1100 px) | Cartão no canto superior esquerdo, histórico encaixado à direita (o palco encolhe), vistas na base |
| Tablet | Mesma organização, com o histórico como folha deslizante na base |
| Celular em pé | Cartão compacto no topo, botão de histórico só com ícone, barra de vistas na base com alvos de 48 px, histórico em folha deslizante. O aviso ✓/✕ aparece sobre o cartão, sem cobrir a calculadora |
| Celular deitado | Cartão em coluna à esquerda, vistas em coluna à direita e histórico em gaveta lateral, liberando a altura para a calculadora |

Também foram considerados: áreas seguras do iPhone (`env(safe-area-inset-*)` com `viewport-fit=cover`), altura dinâmica `100dvh` (barra de endereço do celular), `touch-action: none` no canvas, nenhuma rolagem horizontal e `prefers-reduced-motion`.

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
    MAIN --> HIST[history.js]
    MAIN --> QUIZ[quiz.js]
    MAIN --> UI[ui/hud.js<br/>ui/history-panel.js]
    SCENE --> LAYOUT[layout.js]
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
  calculator.js     lógica pura da calculadora (e registro de cada cálculo)
  history.js        histórico de cálculos e persistência (puro, storage injetado)
  quiz.js           correção dos exercícios, tentativas e placar (puro)
  layout.js         enquadramento responsivo da câmera (puro)
  keypad.js         definição das teclas e mapeamento do teclado
  scene.js          cena Three.js, caderno, ✓/✕ nas páginas, vistas de câmera
  interaction.js    clique, toque, teclado e animação das teclas
  draggable.js      arrasto e duplo toque do lápis e da borracha
  lcd.js            visor em textura de canvas
  exercises.js      geração dos exercícios com o valor esperado
  main.js           ponto de entrada: liga tudo
  styles.css        layout responsivo da página
  ui/
    hud.js          cartão do exercício, placar e avisos ✓/✕
    history-panel.js painel do histórico
tests/              testes unitários e de integração (node:test)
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

São 134 testes, sem dependências extras e sem navegador:

| Arquivo | O que cobre |
| --- | --- |
| `calculator.test.js` | Operações, precisão, formatação, erros, `=` repetido, registro de cada cálculo, restauração de resultado e de conta |
| `history.test.js` | Registro (campos, tipos, erros), ordem do mais recente, exclusão e limpeza, persistência e recuperação após recarregar, dados corrompidos e inválidos, falha e cota do armazenamento, limite configurável, prevenção de duplicados, sincronização entre abas |
| `quiz.test.js` | Respostas corretas e incorretas, nova tentativa, placar, resposta repetida, pontuação duplicada após apagar, folha completa, exercícios gerados que conferem e são resolvíveis na calculadora, integração calculadora → histórico → caderno |
| `layout.test.js` | 11 tamanhos de tela (iPhone SE a ultrawide, em pé e deitado) × 3 vistas: objeto inteiro na tela e sem painel por cima, teclas ≥ 44 px no toque, vista inicial, enquadramento original preservado no desktop, foto cobrindo a área livre, escala sem distorção |
| `interaction.test.js` | Teclado: campos e botões da interface não disparam a calculadora |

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

- O histórico é persistido, mas a folha de exercícios, o placar e a posição do lápis e da borracha não são: recarregar a página sorteia uma folha nova.
- O histórico fica no navegador (`localStorage`). Ele não é sincronizado entre aparelhos e some se o usuário limpar os dados do site.
- A responsividade foi verificada no Chrome de desktop, com viewports reais de celular e tablet (iframes de 360×640 a 1280×800) e testes automatizados de layout. Ainda não foi testada em aparelhos físicos com Safari do iOS ou Chrome do Android.
- Na vista Mesa em celular em pé, a mesa inteira não cabe na proporção da foto. As bordas fora da foto aparecem com um degradê no tom do piso.
- A cena é renderizada a cada quadro (60 fps medidos no desktop). Em aparelhos fracos, as sombras em tempo real são a parte mais cara.
- A calculadora não tem funções científicas (raiz, potência, memória).

## Licença

Sem licença definida. O projeto é privado e não pode ser usado, copiado ou redistribuído sem autorização do autor.
