import { Calculator } from "./calculator.js";
import { createCalculatorScene } from "./scene.js";
import { createInteraction } from "./interaction.js";
import { createDraggable } from "./draggable.js";

const canvas = document.getElementById("scene");
const stage = document.getElementById("stage");
const loading = document.getElementById("loading");

function showError(message) {
  loading.textContent = message;
  loading.classList.add("is-error");
}

async function start() {
  const calculator = new Calculator();
  const scene = await createCalculatorScene(canvas);

  for (const name of ["pencil", "eraser"]) {
    createDraggable({
      canvas,
      camera: scene.camera,
      object: scene.supplies[name],
      getPlaneHeight: () => scene.getSupplyHeight(),
      onMove: (point) => scene.moveSupply(name, point),
      onReturnHome: () => {
        if (name === "eraser" && scene.eraseAnswerAt(scene.supplies.eraser.position)) return;
        scene.resetSupply(name);
      },
      onDragStart: () => scene.setSupplyLifted(name, true),
      onDragEnd: () => scene.setSupplyLifted(name, false),
    });
  }

  const interaction = createInteraction({
    canvas,
    camera: scene.camera,
    keys: scene.keys,
    setKeyDepth: (id, depth) => scene.setKeyDepth(id, depth),
    onHover: (id) => scene.setHovered(id),
    onPress: (id) => {
      const hadOperation = calculator.operator !== null || calculator.lastOperator !== null;
      calculator.press(id);

      if (id === "key_equal" && hadOperation) {
        scene.writeAnswer(calculator.state.text);
      }
      if (id === "key_clear") {
        scene.clearAnswers();
      }
      scene.lcd.render(calculator.state);
    },
  });

  const fit = () => {
    const { width, height } = stage.getBoundingClientRect();
    scene.resize(width, height);
  };
  new ResizeObserver(fit).observe(stage);
  fit();

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    interaction.update(dt, now);
    scene.renderer.render(scene.scene, scene.camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  stage.classList.add("is-ready");
  loading.hidden = true;
}

start().catch((error) => {
  console.error("[calculadora-3d]", error);
  showError("Não foi possível carregar o modelo 3D da calculadora.");
});
