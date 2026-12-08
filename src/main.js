import { Calculator } from "./calculator.js";
import { createCalculatorScene } from "./scene.js";
import { createInteraction } from "./interaction.js";
import { createDraggable } from "./draggable.js";
import { generateExercises } from "./exercises.js";
import { ExerciseSession, RESULT } from "./quiz.js";
import { HistoryStore, HISTORY_STORAGE_KEY, getBrowserStorage } from "./history.js";
import { VIEWS, chooseDefaultView } from "./layout.js";
import { createHud } from "./ui/hud.js";
import { createHistoryPanel } from "./ui/history-panel.js";

const canvas = document.getElementById("scene");
const stage = document.getElementById("stage");
const loading = document.getElementById("loading");
const hudRoot = document.getElementById("hud");

const LOG = "[calculadora-3d]";

const DOCKED_PANEL_QUERY = window.matchMedia("(min-width: 1100px)");
const SIDE_PANEL_QUERY = window.matchMedia("(max-width: 1099.98px) and (max-height: 500px) and (orientation: landscape)");
const TOUCH_QUERY = window.matchMedia("(pointer: coarse)");

function showError(message) {
  loading.hidden = false;
  loading.textContent = message;
  loading.classList.add("is-error");
}

const VIEW_NAMES = {
  [VIEWS.OVERVIEW]: "Mesa",
  [VIEWS.CALCULATOR]: "Calculadora",
  [VIEWS.NOTEBOOK]: "Caderno",
};

async function start() {
  const calculator = new Calculator();
  const history = new HistoryStore({ storage: getBrowserStorage() });
  if (history.lastLoadIssue === "corrupted") {
    console.warn(LOG, "histórico salvo estava ilegível e foi reiniciado");
  } else if (history.lastLoadIssue === "invalid-entries") {
    console.warn(LOG, "registros inválidos do histórico foram descartados");
  }

  let session = new ExerciseSession(generateExercises());

  const scene = await createCalculatorScene(canvas);
  const hud = createHud();


  function refreshExercise() {
    const index = session.currentIndex;
    if (index === -1) {
      hud.setExercise({ complete: true });
      return;
    }
    const item = session.view()[index];
    hud.setExercise({
      number: index + 1,
      total: session.exercises.length,
      expression: item.expression,
      attempts: item.attempts,
      attemptsLeft: item.attemptsLeft,
    });
  }

  function refreshSheet(animateIndex = null) {
    scene.renderSheet(session.view(), { animateIndex });
    refreshExercise();
  }

  function newSheet() {
    session = new ExerciseSession(generateExercises());
    refreshSheet();
    hud.setScore(session.score);
    hud.showFeedback("info", "Nova folha", `${session.exercises.length} exercícios sorteados.`);
  }

  hud.onNewSheet(newSheet, () => !session.isComplete
    && session.view().some((item) => item.answer !== undefined || item.attempts > 0));

  function submitAnswer(text) {
    const outcome = session.submit(text);
    const exercise = outcome.exercise;
    switch (outcome.result) {
      case RESULT.CORRECT:
        refreshSheet(outcome.index);
        hud.setScore(outcome.score, "correct");
        hud.showFeedback("correct", "Resposta correta!", `${exercise.label} ${outcome.answer}`);
        break;
      case RESULT.INCORRECT:
        refreshSheet(outcome.index);
        hud.setScore(outcome.score, "incorrect");
        hud.showFeedback(
          "incorrect",
          "Resposta incorreta!",
          outcome.canRetry
            ? `${exercise.label} ${outcome.answer} · tente de novo`
            : `${exercise.label} ${outcome.answer} · sem novas tentativas`,
        );
        break;
      case RESULT.DUPLICATE:
        hud.showFeedback("info", "Resposta já enviada", `${outcome.answer} já foi tentado no exercício ${exercise.number}.`);
        break;
      case RESULT.COMPLETE:
        hud.showFeedback("info", "Folha concluída", "Toque em Nova folha para sortear novos exercícios.");
        break;
      default:
        break;
    }
  }


  const eraserTip = document.getElementById("eraser-tip");
  const TIP_HALF_WIDTH = 130;

  function showEraserTip(show, event) {
    eraserTip.classList.toggle("is-visible", show);
    eraserTip.setAttribute("aria-hidden", String(!show));
    if (!show) return;
    const left = Math.min(Math.max(event.clientX, TIP_HALF_WIDTH + 8), window.innerWidth - TIP_HALF_WIDTH - 8);
    eraserTip.style.left = `${left}px`;
    eraserTip.style.top = `${event.clientY - 18}px`;
  }
  canvas.addEventListener("pointerleave", () => showEraserTip(false, null));

  for (const name of ["pencil", "eraser"]) {
    createDraggable({
      canvas,
      camera: scene.camera,
      object: scene.supplies[name],
      getPlaneHeight: () => scene.getSupplyHeight(),
      onMove: (point) => scene.moveSupply(name, point),
      onHoverChange: name === "eraser" ? (over, event) => showEraserTip(over, event) : undefined,
      onReturnHome: () => {
        if (name === "eraser") {
          const hit = scene.eraseAnswerAt(scene.supplies.eraser.position, (index) => {
            if (session.erase(index)) refreshSheet();
          });
          if (hit) return;
        }
        scene.resetSupply(name);
      },
      onDragStart: () => {
        if (name === "eraser") showEraserTip(false, null);
        scene.setSupplyLifted(name, true);
      },
      onDragEnd: () => scene.setSupplyLifted(name, false),
    });
  }


  const source = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const interaction = createInteraction({
    canvas,
    camera: scene.camera,
    keys: scene.keys,
    setKeyDepth: (id, depth) => scene.setKeyDepth(id, depth),
    onHover: (id) => scene.setHovered(id),
    onPress: (id) => {
      const before = calculator.calculationCount;
      calculator.press(id);

      if (calculator.calculationCount !== before) {
        const calculation = calculator.lastCalculation;
        try {
          history.add({ ...calculation, source });
        } catch (error) {
          console.error(LOG, "falha ao registrar no histórico", error);
        }
        if (!calculation.repeat) submitAnswer(calculation.text);
      }
      scene.lcd.render(calculator.state);
    },
  });


  let userPickedView = false;
  let initialized = false;

  function setView(view, { animate = true, user = false } = {}) {
    if (user) userPickedView = true;
    scene.setView(view, { animate });
  }

  const panel = createHistoryPanel({
    store: history,
    onUseResult(entry) {
      if (!calculator.loadValue(entry.value)) return;
      scene.lcd.render(calculator.state);
      hud.showFeedback("info", "Resultado no visor", `${entry.expression} = ${entry.result}`);
      revealCalculator();
    },
    onReuse(entry) {
      const { a, operator, b } = entry.operands;
      if (!calculator.loadExpression(a, operator, b)) return;
      scene.lcd.render(calculator.state);
      hud.showFeedback("info", "Conta pronta", `${entry.expression} · pressione = para calcular`);
      revealCalculator();
    },
    onOpenChange() {
      requestAnimationFrame(fit);
    },
    onEmptyChange: (count) => hud.setHistoryCount(count),
  });

  function revealCalculator() {
    if (!DOCKED_PANEL_QUERY.matches && panel.isOpen) panel.setOpen(false);
    if (scene.view === VIEWS.NOTEBOOK) setView(VIEWS.CALCULATOR, { user: true });
  }

  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === HISTORY_STORAGE_KEY) history.sync();
  });

  function measureObstacles() {
    const stageRect = stage.getBoundingClientRect();
    const rects = [];
    for (const element of hudRoot.querySelectorAll("[data-obstacle]")) {
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const r = element.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      rects.push({
        x0: r.left - stageRect.left,
        y0: r.top - stageRect.top,
        x1: r.right - stageRect.left,
        y1: r.bottom - stageRect.top,
      });
    }
    if (panel.isOpen && !DOCKED_PANEL_QUERY.matches) {
      if (SIDE_PANEL_QUERY.matches) {
        const width = panel.element.offsetWidth;
        rects.push({ x0: stageRect.width - width, y0: 0, x1: stageRect.width, y1: stageRect.height });
      } else {
        const height = panel.element.offsetHeight;
        rects.push({ x0: 0, y0: stageRect.height - height, x1: stageRect.width, y1: stageRect.height });
      }
    }
    return rects;
  }

  function fit() {
    const { width, height } = stage.getBoundingClientRect();
    if (!(width > 0 && height > 0)) return;
    const obstacles = measureObstacles();
    scene.resize(width, height, obstacles);

    if (!userPickedView) {
      const view = chooseDefaultView({
        width, height, boxes: scene.boxes, obstacles, touch: TOUCH_QUERY.matches,
      });
      if (!initialized || view !== scene.view) setView(view, { animate: initialized });
    }
    initialized = true;
  }

  hudRoot.hidden = false;
  const resizeObserver = new ResizeObserver(() => fit());
  resizeObserver.observe(stage);
  for (const element of hudRoot.querySelectorAll("[data-obstacle]")) resizeObserver.observe(element);
  resizeObserver.observe(panel.element);
  window.addEventListener("orientationchange", () => requestAnimationFrame(fit));
  DOCKED_PANEL_QUERY.addEventListener?.("change", () => requestAnimationFrame(fit));
  fit();

  refreshSheet();
  hud.setScore(session.score);
  hud.setHistoryCount(history.size);


  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    interaction.update(dt, now);
    scene.update(dt);
    scene.renderer.render(scene.scene, scene.camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  stage.classList.add("is-ready");
  loading.hidden = true;

  window.calculadora3d = Object.freeze({
    get view() { return VIEW_NAMES[scene.view]; },
    get score() { return session.score; },
    get history() { return history.entries; },
    get framing() { return scene.framing; },
    get boxes() { return scene.boxes; },
  });
}

start().catch((error) => {
  console.error(LOG, error);
  showError("Não foi possível carregar o modelo 3D da calculadora.");
});
