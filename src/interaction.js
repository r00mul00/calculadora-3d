import * as THREE from "three";
import { KEYBOARD_MAP } from "./keypad.js";

const MIN_PRESS_MS = 110;

const SPRING_SPEED = 26;

const NO_REPEAT_KEYS = new Set(["key_equal", "key_clear"]);

export function isTypingTarget(target, key) {
  if (!target || typeof target !== "object" || !target.tagName) return false;
  const tag = String(target.tagName).toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable) return true;
  const control = tag === "button" || tag === "a" || target.getAttribute?.("role") === "button";
  return control && (key === "Enter" || key === " " || key === "Escape");
}

function createClickPlayer() {
  let context = null;

  return function playClick() {
    try {
      context ??= new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === "suspended") context.resume();

      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(650, now + 0.03);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      osc.connect(gain).connect(context.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
    }
  };
}

export function createInteraction({ canvas, camera, keys, onPress, onHover, setKeyDepth }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const keyObjects = [...keys.values()];

  const playClick = createClickPlayer();

  const states = new Map(
    [...keys.keys()].map((id) => [id, { holders: 0, pressedUntil: 0, depth: 0 }])
  );
  const activePointers = new Map();
  let hoveredKey = null;

  function pickKey(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(keyObjects, true)[0];
    if (!hit) return null;
    let obj = hit.object;
    while (obj && !obj.userData.keyId) obj = obj.parent;
    return obj ? obj.userData.keyId : null;
  }

  function trigger(keyId, { hold = false } = {}) {
    const state = states.get(keyId);
    if (!state) return;
    state.pressedUntil = performance.now() + MIN_PRESS_MS;
    if (hold) state.holders += 1;
    playClick();
    onPress(keyId);
  }

  function release(keyId) {
    const state = states.get(keyId);
    if (state && state.holders > 0) state.holders -= 1;
  }

  function setHover(keyId) {
    if (keyId === hoveredKey) return;
    hoveredKey = keyId;
    onHover(keyId);
    canvas.style.cursor = keyId ? "pointer" : "default";
  }

  function handlePointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    const keyId = pickKey(event);
    if (!keyId) return;
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    activePointers.set(event.pointerId, keyId);
    trigger(keyId, { hold: true });
  }

  function handlePointerUp(event) {
    const keyId = activePointers.get(event.pointerId);
    if (!keyId) return;
    activePointers.delete(event.pointerId);
    release(keyId);
  }

  function handlePointerMove(event) {
    if (event.pointerType === "touch") return;
    setHover(pickKey(event));
  }

  function handlePointerLeave() {
    setHover(null);
  }

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerleave", handlePointerLeave);

  function handleKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.defaultPrevented || isTypingTarget(event.target, event.key)) return;
    const keyId = KEYBOARD_MAP[event.key];
    if (!keyId) return;
    if (event.repeat && NO_REPEAT_KEYS.has(keyId)) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    trigger(keyId);
  }
  window.addEventListener("keydown", handleKeyDown);

  function update(dt, now = performance.now()) {
    for (const [keyId, state] of states) {
      const pressed = state.holders > 0 || now < state.pressedUntil;
      const target = pressed ? 1 : 0;
      const step = 1 - Math.exp(-SPRING_SPEED * dt);
      const next = state.depth + (target - state.depth) * step;
      state.depth = Math.abs(next - target) < 1e-3 ? target : next;
      setKeyDepth(keyId, state.depth);
    }
  }

  return {
    update,
    trigger,
    dispose() {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", handlePointerUp);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("keydown", handleKeyDown);
    },
  };
}
