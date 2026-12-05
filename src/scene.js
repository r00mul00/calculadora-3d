import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KEYS, KEY_COLORS } from "./keypad.js";
import { Lcd } from "./lcd.js";
import { EXERCISE_COUNT, PAGE_HEADINGS, generateExercises } from "./exercises.js";

const HANDWRITING_FONT = '"Segoe Print", "Comic Sans MS", "Bradley Hand", cursive';

export const IMAGE_WIDTH = 1537;
export const IMAGE_HEIGHT = 1023;

export const PX_PER_METER = 1400;

export const CALCULATOR_PLACEMENT = { x: 1105, y: 230, yaw: -0.05 };

const BACKGROUND_SHIFT_DOWN_PX = 60;

const CALCULATOR_HALF_HEIGHT_PX = (0.221 * PX_PER_METER) / 2;

const CALCULATOR_MARGIN_PX = 15;

const CAMERA_HEIGHT = 1500;

export const NOTEBOOK_PLACEMENT = { scale: 1.4, yaw: 0 };

export const DESK_CENTER_PX = { x: 770, y: 300 };

const PENCIL_PICKUP_PX = 60;

const CALCULATOR_TOP_PX = (0.0025 + 0.016 + 0.008) * PX_PER_METER + 3;

const CALCULATOR_HALF_WIDTH_PX = (0.108 * PX_PER_METER) / 2;

const NOTEBOOK_TOP_M = 0.008;

const NOTEBOOK_CALCULATOR_OFFSET_X = 110;

const NOTEBOOK_URL = "models/notebook.glb";
const PENCIL_URL = "models/pencil.glb";
const ERASER_URL = "models/eraser.glb";

export const SUPPLIES_PLACEMENT = {
  pencil: { dx: 290, dy: -10, yaw: Math.PI / 2 },
  eraser: { dx: 290, dy: 165, yaw: 0 },
};

export const KEY_TRAVEL = 0.0035;

const MODEL_URL = "models/calculator.glb";

export function imageToWorld(px, py) {
  return { x: px - IMAGE_WIDTH / 2, z: py - IMAGE_HEIGHT / 2 };
}

function createLabelTexture(label, kind) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const colors = KEY_COLORS[kind];

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, size, size);

  const shade = ctx.createLinearGradient(0, 0, 0, size);
  shade.addColorStop(0, "rgba(255,255,255,0.10)");
  shade.addColorStop(1, "rgba(0,0,0,0.06)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = colors.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const isWord = label.length > 2;
  ctx.font = `600 ${isWord ? 72 : 128}px "Segoe UI", Arial, Helvetica, sans-serif`;
  ctx.fillText(label, size / 2, size / 2 + 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(0,0,0,0.55)");
  gradient.addColorStop(0.6, "rgba(0,0,0,0.25)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function drawPage(ctx, side, exercises, answers) {
  const width = 1024;
  const height = 1400;
  const ANSWER_INK = "#b3261e";

  ctx.fillStyle = "#fbfbf8";
  ctx.fillRect(0, 0, width, height);

  const top = 180;
  const bottom = height - 40;
  const rows = 22;
  ctx.strokeStyle = "rgba(120, 168, 220, 0.85)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= rows; i++) {
    const y = top + (i * (bottom - top)) / rows;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const marginX = side === "left" ? width * 0.12 : width * 0.88;
  ctx.strokeStyle = "rgba(220, 96, 96, 0.9)";
  ctx.beginPath();
  ctx.moveTo(marginX, 0);
  ctx.lineTo(marginX, height);
  ctx.stroke();

  const ink = "#27365e";
  const textX = side === "left" ? width * 0.17 : width * 0.15;
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  if (PAGE_HEADINGS[side]) {
    ctx.font = `bold 60px ${HANDWRITING_FONT}`;
    ctx.fillText(PAGE_HEADINGS[side], textX, top - 70);
  }

  const lineStep = (bottom - top) / rows;
  ctx.font = `40px ${HANDWRITING_FONT}`;
  const boxes = [];
  exercises.forEach((exercise, index) => {
    const ruledLine = top + (2 * index + 1) * lineStep;
    ctx.fillText(exercise, textX, ruledLine - 14);

    if (answers[index] !== undefined) {
      const answerX = textX + ctx.measureText(exercise).width + 36;
      ctx.fillStyle = ANSWER_INK;
      ctx.fillText(answers[index], answerX, ruledLine - 14);
      ctx.fillStyle = ink;
      const answerWidth = ctx.measureText(answers[index]).width;
      boxes.push({
        index,
        x0: answerX - 10,
        x1: answerX + answerWidth + 10,
        y0: ruledLine - 50,
        y1: ruledLine + 10,
      });
    }
  });
  return boxes;
}

function createPageTexture(side, initialExercises = []) {
  let exercises = initialExercises;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1400;
  const ctx = canvas.getContext("2d");

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;

  const page = {
    texture,
    setExercises(list) {
      exercises = list;
    },
    writeAnswers(answers) {
      page.answerBoxes = drawPage(ctx, side, exercises, answers);
      texture.needsUpdate = true;
    },
  };
  page.writeAnswers([]);
  return page;
}

function collectParts(gltfScene) {
  const keys = new Map();
  let screenMesh = null;

  gltfScene.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.name === "lcd_display") screenMesh = obj;
    if (!obj.name.startsWith("key_") || !KEYS[obj.name]) return;

    let root = obj;
    while (root.parent && root.parent.name === obj.name) root = root.parent;
    if (!keys.has(obj.name)) keys.set(obj.name, root);
  });

  return { keys, screenMesh };
}

export async function createCalculatorScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  const fovDeg = THREE.MathUtils.radToDeg(2 * Math.atan(IMAGE_HEIGHT / 2 / CAMERA_HEIGHT));
  const camera = new THREE.PerspectiveCamera(fovDeg, IMAGE_WIDTH / IMAGE_HEIGHT, 10, 6000);
  camera.up.set(0, 0, -1);
  camera.position.set(0, CAMERA_HEIGHT, 0);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.1));
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const sun = new THREE.DirectionalLight(0xfff6e8, 1.6);
  sun.position.set(520, 1100, -420);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -IMAGE_WIDTH / 2;
  sun.shadow.camera.right = IMAGE_WIDTH / 2;
  sun.shadow.camera.top = IMAGE_HEIGHT / 2;
  sun.shadow.camera.bottom = -IMAGE_HEIGHT / 2;
  sun.shadow.camera.near = 200;
  sun.shadow.camera.far = 3000;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(IMAGE_WIDTH, IMAGE_HEIGHT),
    new THREE.ShadowMaterial({ color: 0x0b1020, opacity: 0.32 })
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  const { x: cx, z: cz } = imageToWorld(CALCULATOR_PLACEMENT.x, CALCULATOR_PLACEMENT.y);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(0.135 * PX_PER_METER, 0.245 * PX_PER_METER),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    })
  );
  contact.rotation.order = "YXZ";
  contact.rotation.set(-Math.PI / 2, CALCULATOR_PLACEMENT.yaw, 0);
  contact.position.set(cx, 0.2, cz);
  scene.add(contact);

  const loader = new GLTFLoader();
  const notebookGltf = await loader.loadAsync(NOTEBOOK_URL);
  const notebook = new THREE.Group();
  notebook.name = "notebook";
  notebook.scale.setScalar(PX_PER_METER * NOTEBOOK_PLACEMENT.scale);
  notebook.rotation.y = NOTEBOOK_PLACEMENT.yaw;
  notebook.add(notebookGltf.scene);
  const pages = {};
  const pageMeshes = {};
  const answers = [];
  let exercises = generateExercises(EXERCISE_COUNT);
  notebook.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (obj.material && obj.material.name === "page_paper") {
      obj.material = obj.material.clone();
      obj.geometry.computeBoundingBox();
      const centerX = obj.geometry.boundingBox.getCenter(new THREE.Vector3()).x;
      const side = centerX < 0 ? "left" : "right";
      pages[side] = createPageTexture(side, side === "left" ? exercises : []);
      pageMeshes[side] = obj;
      obj.material.map = pages[side].texture;
      obj.material.needsUpdate = true;
    }
  });
  scene.add(notebook);

  const [pencilGltf, eraserGltf] = await Promise.all([
    loader.loadAsync(PENCIL_URL),
    loader.loadAsync(ERASER_URL),
  ]);
  const suppliesGroups = {};
  let liftPx = 0;
  const eraserScrub = { x: 0, z: 0 };
  let eraseBusy = false;
  const liftedSupplies = { pencil: false, eraser: false };

  function applySupplyPlacement(name) {
    const { group, placement } = suppliesGroups[name];
    const desk = imageToWorld(DESK_CENTER_PX.x, DESK_CENTER_PX.y);
    const x = desk.x + placement.dx;
    const z = desk.z + placement.dy;

    const calcX = desk.x + NOTEBOOK_CALCULATOR_OFFSET_X;
    const overCalculator = Math.abs(x - calcX) < CALCULATOR_HALF_WIDTH_PX
      && Math.abs(z - desk.z) < CALCULATOR_HALF_HEIGHT_PX;
    let height = liftPx;
    if (overCalculator) height += CALCULATOR_TOP_PX;
    if (liftedSupplies[name]) height = liftPx + PENCIL_PICKUP_PX;

    group.position.set(x + (name === "eraser" ? eraserScrub.x : 0), height,
      z + (name === "eraser" ? eraserScrub.z : 0));
    group.rotation.y = placement.yaw;
  }
  for (const [name, gltfScene, placement] of [
    ["pencil", pencilGltf.scene, { ...SUPPLIES_PLACEMENT.pencil }],
    ["eraser", eraserGltf.scene, { ...SUPPLIES_PLACEMENT.eraser }],
  ]) {
    const group = new THREE.Group();
    group.name = name;
    group.scale.setScalar(PX_PER_METER);
    group.add(gltfScene);
    group.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    scene.add(group);
    suppliesGroups[name] = { group, placement };
  }

  const gltf = await loader.loadAsync(MODEL_URL);
  const root = new THREE.Group();
  root.name = "calculator";
  root.scale.setScalar(PX_PER_METER);
  root.position.set(cx, 0, cz);
  root.rotation.y = CALCULATOR_PLACEMENT.yaw;
  root.add(gltf.scene);
  scene.add(root);

  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const { keys, screenMesh } = collectParts(gltf.scene);
  const missing = Object.keys(KEYS).filter((id) => !keys.has(id));
  if (missing.length) throw new Error(`Teclas ausentes no modelo: ${missing.join(", ")}`);

  for (const [id, group] of keys) {
    group.userData.keyId = id;
    group.userData.restY = group.position.y;
    const { kind, label } = KEYS[id];
    const labelTexture = createLabelTexture(label, kind);

    group.traverse((child) => {
      if (!child.isMesh) return;
      child.material = child.material.clone();
      if (child.material.name === "key_label") child.material.map = labelTexture;
      child.userData.keyId = id;
    });
  }

  const lcd = new Lcd();
  screenMesh.material = screenMesh.material.clone();
  screenMesh.material.map = lcd.texture;
  screenMesh.material.needsUpdate = true;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  return {
    renderer,
    scene,
    camera,
    root,
    keys,
    lcd,

    supplies: {
      pencil: suppliesGroups.pencil.group,
      eraser: suppliesGroups.eraser.group,
    },

    setSupplyLifted(name, on) {
      liftedSupplies[name] = on;
      applySupplyPlacement(name);
    },

    getSupplyHeight() {
      return liftPx;
    },

    moveSupply(name, point) {
      const desk = imageToWorld(DESK_CENTER_PX.x, DESK_CENTER_PX.y);
      const placement = suppliesGroups[name].placement;
      placement.dx = point.x - desk.x;
      placement.dy = point.z - desk.z;
      applySupplyPlacement(name);
    },

    resetSupply(name) {
      suppliesGroups[name].placement = { ...SUPPLIES_PLACEMENT[name] };
      applySupplyPlacement(name);
    },

    writeAnswer(text) {
      if (!pages.left) return false;
      const free = exercises.findIndex((_, i) => answers[i] === undefined);
      if (free === -1) return false;
      answers[free] = text;
      pages.left.writeAnswers(answers);
      return true;
    },

    eraseAnswerAt(point) {
      const page = pages.left;
      const mesh = pageMeshes.left;
      if (!page || !mesh) return false;

      mesh.updateWorldMatrix(true, false);
      const local = mesh.worldToLocal(new THREE.Vector3(point.x, 0, point.z));
      const box = mesh.geometry.boundingBox;
      const col = ((local.x - box.min.x) / (box.max.x - box.min.x)) * 1024;
      const row = ((local.z - box.min.z) / (box.max.z - box.min.z)) * 1400;

      const hit = (page.answerBoxes || []).find(
        (b) => col >= b.x0 && col <= b.x1 && row >= b.y0 && row <= b.y1,
      );
      if (!hit) return false;
      if (eraseBusy) return true;

      eraseBusy = true;
      const index = hit.index;
      const duration = 700;
      const cycles = 4;
      const amplitude = 26;
      const startTime = performance.now();
      const step = (now) => {
        const t = Math.min((now - startTime) / duration, 1);
        eraserScrub.x = Math.sin(t * cycles * Math.PI * 2) * amplitude * (1 - 0.4 * t);
        eraserScrub.z = Math.sin(t * Math.PI * 2) * 4;
        applySupplyPlacement("eraser");
        if (t < 1) {
          requestAnimationFrame(step);
          return;
        }
        eraserScrub.x = 0;
        eraserScrub.z = 0;
        applySupplyPlacement("eraser");
        answers[index] = undefined;
        page.writeAnswers(answers);
        eraseBusy = false;
      };
      requestAnimationFrame(step);
      return true;
    },

    clearAnswers() {
      answers.length = 0;
      exercises = generateExercises(EXERCISE_COUNT);
      if (pages.left) {
        pages.left.setExercises(exercises);
        pages.left.writeAnswers(answers);
      }
    },

    resize(width, height) {
      renderer.setSize(width, height, false);

      const s = Math.max(width / IMAGE_WIDTH, height / IMAGE_HEIGHT);
      const visibleH = height / s;

      const calcY = DESK_CENTER_PX.y;
      const slack = Math.max(0, visibleH / 2 - (CALCULATOR_HALF_HEIGHT_PX + CALCULATOR_MARGIN_PX));
      const shift = Math.min(BACKGROUND_SHIFT_DOWN_PX, slack);
      const cy = THREE.MathUtils.clamp(calcY - shift, visibleH / 2, IMAGE_HEIGHT - visibleH / 2);

      const targetZ = cy - IMAGE_HEIGHT / 2;

      camera.aspect = width / height;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(visibleH / 2 / CAMERA_HEIGHT));
      camera.position.set(0, CAMERA_HEIGHT, targetZ);
      camera.lookAt(0, 0, targetZ);
      camera.updateProjectionMatrix();

      const desk = imageToWorld(DESK_CENTER_PX.x, DESK_CENTER_PX.y);
      notebook.position.set(desk.x, 0, desk.z);

      const lift = NOTEBOOK_TOP_M * NOTEBOOK_PLACEMENT.scale * PX_PER_METER;
      liftPx = lift;
      root.position.set(desk.x + NOTEBOOK_CALCULATOR_OFFSET_X, lift, desk.z);
      contact.position.set(desk.x + NOTEBOOK_CALCULATOR_OFFSET_X, lift + 0.2, desk.z);

      for (const { group, placement } of Object.values(suppliesGroups)) {
        group.position.set(desk.x + placement.dx, lift, desk.z + placement.dy);
        group.rotation.y = placement.yaw;
      }
      for (const name of Object.keys(suppliesGroups)) applySupplyPlacement(name);

      const bg = document.getElementById("background");
      if (bg) {
        const w = IMAGE_WIDTH * s;
        const h = IMAGE_HEIGHT * s;
        bg.style.width = `${w}px`;
        bg.style.height = `${h}px`;
        bg.style.left = `${(width - w) / 2}px`;
        bg.style.top = `${height / 2 - cy * s}px`;
      }
    },

    setHovered(keyId) {
      for (const [id, group] of keys) {
        const intensity = id === keyId ? 0.12 : 0;
        group.traverse((child) => {
          if (child.isMesh && child.material.emissive) {
            child.material.emissive.setRGB(intensity, intensity, intensity);
          }
        });
      }
    },

    setKeyDepth(keyId, depth) {
      const group = keys.get(keyId);
      group.position.y = group.userData.restY - KEY_TRAVEL * depth;
    },

    dispose() {
      lcd.dispose();
      renderer.dispose();
    },
  };
}
