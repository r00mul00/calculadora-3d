
const SVG_NS = "http://www.w3.org/2000/svg";

const ICON_PATHS = {
  correct: ["M6 12.5 L10.2 16.5 L18 7.5"],
  incorrect: ["M7 7 L17 17", "M17 7 L7 17"],
  info: ["M12 7.5 L12 8", "M12 11 L12 16.5"],
};

function createIcon(kind) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("feedback-icon-svg");
  for (const d of ICON_PATHS[kind] || ICON_PATHS.info) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("pathLength", "1");
    svg.append(path);
  }
  return svg;
}

const NEW_SHEET_CONFIRM_MS = 3500;

const FEEDBACK_DURATION_MS = { correct: 2200, incorrect: 2800, info: 2600 };

export function createHud(doc = document) {
  const el = {
    exerciseLabel: doc.getElementById("exercise-label"),
    exerciseText: doc.getElementById("exercise-text"),
    exerciseNote: doc.getElementById("exercise-note"),
    correct: doc.getElementById("score-correct"),
    incorrect: doc.getElementById("score-incorrect"),
    progress: doc.getElementById("score-progress"),
    historyCount: doc.getElementById("history-count"),
    viewButtons: [...doc.querySelectorAll("[data-view]")],
    feedback: doc.getElementById("feedback"),
    newSheet: doc.getElementById("new-sheet"),
  };
  const newSheetLabel = el.newSheet.querySelector(".new-sheet-label");

  let hideTimer = 0;
  const viewListeners = new Set();

  let newSheetHandler = null;
  let confirmNewSheet = () => false;
  let newSheetArmed = false;
  let newSheetTimer = 0;

  function disarmNewSheet() {
    newSheetArmed = false;
    clearTimeout(newSheetTimer);
    newSheetLabel.textContent = "Nova folha";
    el.newSheet.classList.remove("is-armed");
    el.newSheet.setAttribute("aria-label", "Nova folha: sortear novos exercícios");
  }

  el.newSheet.addEventListener("click", () => {
    if (!newSheetHandler) return;
    if (!newSheetArmed && confirmNewSheet()) {
      newSheetArmed = true;
      newSheetLabel.textContent = "Confirmar?";
      el.newSheet.classList.add("is-armed");
      el.newSheet.setAttribute("aria-label", "Confirmar: descartar as respostas e sortear novos exercícios");
      newSheetTimer = setTimeout(disarmNewSheet, NEW_SHEET_CONFIRM_MS);
      return;
    }
    disarmNewSheet();
    newSheetHandler();
  });
  disarmNewSheet();

  for (const button of el.viewButtons) {
    button.addEventListener("click", () => {
      for (const listener of viewListeners) listener(button.dataset.view);
    });
  }

  function bump(node) {
    node.classList.remove("is-bumped");
    void node.offsetWidth;
    node.classList.add("is-bumped");
  }

  return {
    setExercise({ number, total, expression, attempts = 0, attemptsLeft = 0, complete = false }) {
      if (complete) {
        el.exerciseLabel.textContent = "Folha concluída";
        el.exerciseText.textContent = "Toque em Nova folha para continuar";
        el.exerciseNote.textContent = "";
        return;
      }
      el.exerciseLabel.textContent = `Exercício ${number} de ${total}`;
      el.exerciseText.textContent = `${expression} = ?`;
      el.exerciseNote.textContent = attempts > 0
        ? `Nova tentativa · ${attemptsLeft === 1 ? "última chance" : `${attemptsLeft} restantes`}`
        : "";
    },

    setScore({ correct, incorrect, answered, total }, changed = null) {
      el.correct.textContent = String(correct);
      el.incorrect.textContent = String(incorrect);
      el.progress.textContent = `${answered}/${total}`;
      el.progress.parentElement?.setAttribute(
        "aria-label",
        `${correct} acertos, ${incorrect} erros, ${answered} de ${total} exercícios concluídos`,
      );
      if (changed === "correct") bump(el.correct.parentElement);
      if (changed === "incorrect") bump(el.incorrect.parentElement);
    },

    setHistoryCount(count) {
      el.historyCount.textContent = String(count);
      el.historyCount.hidden = count === 0;
    },

    setView(view) {
  let newSheetHandler = null;
  let confirmNewSheet = () => false;
  let newSheetArmed = false;
  let newSheetTimer = 0;

  function disarmNewSheet() {
    newSheetArmed = false;
    clearTimeout(newSheetTimer);
    newSheetLabel.textContent = "Nova folha";
    el.newSheet.classList.remove("is-armed");
    el.newSheet.setAttribute("aria-label", "Nova folha: sortear novos exercícios");
  }

  el.newSheet.addEventListener("click", () => {
    if (!newSheetHandler) return;
    if (!newSheetArmed && confirmNewSheet()) {
      newSheetArmed = true;
      newSheetLabel.textContent = "Confirmar?";
      el.newSheet.classList.add("is-armed");
      el.newSheet.setAttribute("aria-label", "Confirmar: descartar as respostas e sortear novos exercícios");
      newSheetTimer = setTimeout(disarmNewSheet, NEW_SHEET_CONFIRM_MS);
      return;
    }
    disarmNewSheet();
    newSheetHandler();
  });
  disarmNewSheet();

  for (const button of el.viewButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.view === view));
      }
    },

    onNewSheet(handler, needsConfirm = () => false) {
      newSheetHandler = handler;
      confirmNewSheet = needsConfirm;
    },

    onViewChange(listener) {
      viewListeners.add(listener);
      return () => viewListeners.delete(listener);
    },

    showFeedback(kind, title, detail = "") {
      const box = el.feedback;
      clearTimeout(hideTimer);
      box.replaceChildren();
      box.className = `feedback feedback--${kind}`;

      const icon = doc.createElement("span");
      icon.className = "feedback-icon";
      icon.append(createIcon(kind));
      const text = doc.createElement("span");
      text.className = "feedback-text";
      const strong = doc.createElement("strong");
      strong.textContent = title;
      text.append(strong);
      if (detail) {
        const small = doc.createElement("span");
        small.textContent = detail;
        text.append(small);
      }
      box.append(icon, text);

      void box.offsetWidth;
      box.classList.add("is-visible");
      hideTimer = setTimeout(() => box.classList.remove("is-visible"), FEEDBACK_DURATION_MS[kind] ?? 2400);
    },
  };
}
