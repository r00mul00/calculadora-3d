import * as THREE from "three";

const DOUBLE_TAP_MS = 350;

export function createDraggable({
  canvas, camera, object, getPlaneHeight, onMove, onReturnHome, onDragStart, onDragEnd, onHoverChange,
}) {
  let hovering = false;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  let draggingPointer = null;
  let lastTapTime = 0;

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  }

  function isOverObject(event) {
    updatePointer(event);
    return raycaster.intersectObject(object, true).length > 0;
  }

  function handlePointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (!isOverObject(event)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
    }

    const now = performance.now();
    if (now - lastTapTime < DOUBLE_TAP_MS) {
      lastTapTime = 0;
      draggingPointer = null;
      onReturnHome();
      return;
    }
    lastTapTime = now;
    draggingPointer = event.pointerId;
    canvas.style.cursor = "grabbing";
    onDragStart?.();
  }

  function handlePointerMove(event) {
    if (draggingPointer !== event.pointerId) {
      if (event.pointerType !== "touch") {
        const over = isOverObject(event);
        if (over) canvas.style.cursor = "grab";
        if (over !== hovering) {
          hovering = over;
          onHoverChange?.(over, event);
        }
      }
      return;
    }

    updatePointer(event);
    plane.setFromNormalAndCoplanarPoint(up, new THREE.Vector3(0, getPlaneHeight(), 0));
    if (raycaster.ray.intersectPlane(plane, hit)) {
      onMove(hit);
    }
  }

  function handlePointerUp(event) {
    if (draggingPointer !== event.pointerId) return;
    draggingPointer = null;
    canvas.style.cursor = "default";
    onDragEnd?.();
  }

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);

  return {
    dispose() {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", handlePointerUp);
    },
  };
}
