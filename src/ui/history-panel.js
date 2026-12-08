import { HISTORY_LIMIT_OPTIONS } from "../history.js";

const CLEAR_CONFIRM_MS = 3500;

export function createHistoryPanel({
  store,
  doc = document,
  onUseResult,
  onReuse,
  onOpenChange,
  onEmptyChange,
}) {
  const panel = doc.getElementById("history-panel");
  const toggle = doc.getElementById("history-toggle");
  const closeButton = doc.getElementById("history-close");
  const list = doc.getElementById("history-list");
  const empty = doc.getElementById("history-empty");
  const clearButton = doc.getElementById("history-clear");
  const limitSelect = doc.getElementById("history-limit");
  const status = doc.getElementById("history-status");

  let open = false;
  let clearArmed = false;
  let clearTimer = 0;
  let lastRenderedIds = new Set();

  const options = [...new Set([...HISTORY_LIMIT_OPTIONS, store.limit])].sort((a, b) => a - b);
  limitSelect.replaceChildren(...options.map((value) => {
    const option = doc.createElement("option");
    option.value = String(value);
    option.textContent = `${value} registros`;
    return option;
  }));
  limitSelect.value = String(store.limit);
  limitSelect.addEventListener("change", () => {
    store.setLimit(Number(limitSelect.value));
  });

  function disarmClear() {
    clearArmed = false;
    clearTimeout(clearTimer);
    clearButton.textContent = "Limpar tudo";
    clearButton.classList.remove("is-armed");
  }

  clearButton.addEventListener("click", () => {
    if (!store.size) return;
    if (!clearArmed) {
      clearArmed = true;
      clearButton.textContent = "Confirmar limpeza";
      clearButton.classList.add("is-armed");
      clearTimer = setTimeout(disarmClear, CLEAR_CONFIRM_MS);
      return;
    }
    disarmClear();
    store.clear();
  });

  function renderItem(entry, isNew) {
    const item = doc.createElement("li");
    item.className = `history-item${entry.error ? " is-error" : ""}${isNew ? " is-new" : ""}`;
    item.dataset.id = entry.id;

    const main = doc.createElement("button");
    main.type = "button";
    main.className = "history-main";
    main.dataset.action = "use";
    main.disabled = entry.error;
    main.title = entry.error ? "Cálculo com erro" : "Usar este resultado na calculadora";
    main.setAttribute(
      "aria-label",
      entry.error
        ? `${entry.expression} deu erro, ${entry.date} às ${entry.time}`
        : `Usar resultado ${entry.result} de ${entry.expression}, ${entry.typeLabel}, ${entry.date} às ${entry.time}`,
    );

    const meta = doc.createElement("span");
    meta.className = "history-meta";
    const type = doc.createElement("span");
    type.className = `history-type history-type--${entry.type}`;
    type.textContent = entry.typeLabel;
    const time = doc.createElement("time");
    time.dateTime = new Date(entry.timestamp).toISOString();
    time.textContent = `${entry.date} · ${entry.time}`;
    meta.append(type, time);

    const expression = doc.createElement("span");
    expression.className = "history-expression";
    expression.textContent = `${entry.expression} =`;
    const result = doc.createElement("span");
    result.className = "history-result";
    result.textContent = entry.result;

    main.append(meta, expression, result);

    const actions = doc.createElement("div");
    actions.className = "history-actions";
    const reuse = doc.createElement("button");
    reuse.type = "button";
    reuse.className = "history-action";
    reuse.dataset.action = "reuse";
    reuse.title = "Refazer esta conta";
    reuse.setAttribute("aria-label", `Refazer a conta ${entry.expression}`);
    reuse.textContent = "↻";
    const remove = doc.createElement("button");
    remove.type = "button";
    remove.className = "history-action history-action--delete";
    remove.dataset.action = "delete";
    remove.title = "Excluir registro";
    remove.setAttribute("aria-label", `Excluir o registro ${entry.expression} = ${entry.result}`);
    remove.textContent = "✕";
    actions.append(reuse, remove);

    item.append(main, actions);
    return item;
  }

  function render(entries = store.entries) {
    const fragment = doc.createDocumentFragment();
    const ids = new Set();
    for (const entry of entries) {
      ids.add(entry.id);
      fragment.append(renderItem(entry, lastRenderedIds.size > 0 && !lastRenderedIds.has(entry.id)));
    }
    lastRenderedIds = ids.size ? ids : new Set(["__empty__"]);
    list.replaceChildren(fragment);
    empty.hidden = entries.length > 0;
    clearButton.disabled = entries.length === 0;
    if (entries.length === 0) disarmClear();
    if (limitSelect.value !== String(store.limit)) limitSelect.value = String(store.limit);

    status.textContent = store.persistent
      ? `${entries.length} de até ${store.limit} registros · salvo neste navegador`
      : "O navegador bloqueou o armazenamento: o histórico vale só nesta sessão.";
    status.classList.toggle("is-warning", !store.persistent);
    onEmptyChange?.(entries.length);
  }

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button || !list.contains(button)) return;
    const item = button.closest(".history-item");
    const entry = item && store.get(item.dataset.id);
    if (!entry) return;

    if (button.dataset.action === "use") onUseResult?.(entry);
    if (button.dataset.action === "reuse") onReuse?.(entry);
    if (button.dataset.action === "delete") {
      const neighbor = item.nextElementSibling || item.previousElementSibling;
      const neighborId = neighbor?.dataset.id;
      store.remove(entry.id);
      const target = neighborId && list.querySelector(`[data-id="${CSS.escape(neighborId)}"] .history-action--delete`);
      (target || closeButton).focus({ preventScroll: true });
    }
  });

  function handleKeydown(event) {
    if (!open || event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setOpen(false);
  }

  function setOpen(next, { focus = true } = {}) {
    if (next === open) return;
    open = next;
    const focusWasInside = panel.contains(doc.activeElement);
    panel.classList.toggle("is-open", open);
    panel.toggleAttribute("inert", !open);
    panel.setAttribute("aria-hidden", String(!open));
    toggle.setAttribute("aria-expanded", String(open));
    doc.body.classList.toggle("history-open", open);
    if (open) {
      window.addEventListener("keydown", handleKeydown, true);
      if (focus) closeButton.focus({ preventScroll: true });
    } else {
      window.removeEventListener("keydown", handleKeydown, true);
      disarmClear();
      if (focus && focusWasInside) toggle.focus({ preventScroll: true });
    }
    onOpenChange?.(open);
  }

  toggle.addEventListener("click", () => setOpen(!open));
  closeButton.addEventListener("click", () => setOpen(false));

  store.subscribe((entries) => render(entries));
  setOpen(false, { focus: false });
  panel.toggleAttribute("inert", true);
  panel.setAttribute("aria-hidden", "true");
  render();

  return {
    get isOpen() {
      return open;
    },
    get element() {
      return panel;
    },
    setOpen,
    render,
  };
}
