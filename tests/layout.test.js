import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  IMAGE_WIDTH,
  IMAGE_HEIGHT,
  VIEWS,
  VIEW_LIST,
  MIN_KEY_PITCH,
  availableRect,
  chooseDefaultView,
  computeFraming,
  containsBox,
  imageToScreen,
  insetsFromObstacles,
  keyPitch,
  legacyFraming,
  lerpFraming,
  rectsIntersect,
  viewportClass,
} from "../src/layout.js";

const BOXES = Object.freeze({
  calculator: { x0: 797, x1: 963, y0: 142, y1: 458 },
  notebook: { x0: 425, x1: 765, y0: 68, y1: 532 },
  content: { x0: 412, x1: 1128, y0: 55, y1: 545 },
});

const OBSTACLES = {
  phone: (w, h) => [
    { x0: 8, y0: 8, x1: w - 60, y1: 92 },
    { x0: w - 52, y0: 8, x1: w - 8, y1: 52 },
    { x0: 8, y0: h - 64, x1: w - 8, y1: h - 8 },
  ],
  landscape: (w, h) => [
    { x0: 8, y0: 8, x1: 196, y1: 130 },
    { x0: w - 52, y0: 8, x1: w - 8, y1: 52 },
    { x0: w - 68, y0: h / 2 - 90, x1: w - 8, y1: h / 2 + 90 },
  ],
  wide: (w, h) => [
    { x0: 16, y0: 16, x1: 306, y1: 126 },
    { x0: w - 160, y0: 16, x1: w - 16, y1: 60 },
    { x0: w / 2 - 170, y0: h - 68, x1: w / 2 + 170, y1: h - 16 },
  ],
};

const DEVICES = [
  { name: "iPhone SE", width: 375, height: 667, ui: "phone", touch: true },
  { name: "iPhone 14", width: 390, height: 844, ui: "phone", touch: true },
  { name: "Android compacto", width: 360, height: 640, ui: "phone", touch: true },
  { name: "Android deitado", width: 844, height: 390, ui: "landscape", touch: true },
  { name: "iPhone deitado", width: 667, height: 375, ui: "landscape", touch: true },
  { name: "iPad em pé", width: 768, height: 1024, ui: "wide", touch: true },
  { name: "iPad deitado", width: 1024, height: 768, ui: "wide", touch: true },
  { name: "Notebook", width: 1366, height: 768, ui: "wide", touch: false },
  { name: "Full HD", width: 1920, height: 1080, ui: "wide", touch: false },
  { name: "Monitor 1440p", width: 2560, height: 1440, ui: "wide", touch: false },
  { name: "Ultrawide", width: 3440, height: 1440, ui: "wide", touch: false },
];

const toScreen = (framing, { width, height }, box) => {
  const a = imageToScreen(framing, width, height, box.x0, box.y0);
  const b = imageToScreen(framing, width, height, box.x1, box.y1);
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
};

const TARGET = { calculator: BOXES.calculator, notebook: BOXES.notebook, overview: BOXES.content };

describe("comportamento em diferentes tamanhos de tela", () => {
  for (const device of DEVICES) {
    const obstacles = OBSTACLES[device.ui](device.width, device.height);

    for (const view of VIEW_LIST) {
      test(`${device.name} (${device.width}×${device.height}) · vista ${view}: objeto inteiro e sem painel por cima`, () => {
        const framing = computeFraming({ ...device, view, boxes: BOXES, obstacles });
        assert.ok(framing.scale > 0 && Number.isFinite(framing.scale));
        const screen = toScreen(framing, device, TARGET[view]);
        const tol = 1;
        assert.ok(
          screen.x0 >= -tol && screen.y0 >= -tol && screen.x1 <= device.width + tol && screen.y1 <= device.height + tol,
          `cortado: ${JSON.stringify(screen)}`,
        );
        for (const r of obstacles) {
          assert.ok(!rectsIntersect(r, { x0: screen.x0 + tol, y0: screen.y0 + tol, x1: screen.x1 - tol, y1: screen.y1 - tol }),
            `sobreposto por ${JSON.stringify(r)}`);
        }
      });
    }

    test(`${device.name}: a calculadora tem teclas adequadas ao toque na vista inicial`, () => {
      const view = chooseDefaultView({ ...device, boxes: BOXES, obstacles });
      const framing = computeFraming({ ...device, view, boxes: BOXES, obstacles });
      const min = device.touch ? MIN_KEY_PITCH.touch : MIN_KEY_PITCH.mouse;
      assert.ok(keyPitch(framing, BOXES.calculator) >= min,
        `${view}: ${keyPitch(framing, BOXES.calculator).toFixed(1)} px por coluna`);
    });
  }

  test("celulares começam na vista da calculadora; monitores, na mesa inteira", () => {
    const pick = (d) => chooseDefaultView({ ...d, boxes: BOXES, obstacles: OBSTACLES[d.ui](d.width, d.height) });
    for (const d of DEVICES.filter((x) => x.ui !== "wide")) assert.equal(pick(d), VIEWS.CALCULATOR, d.name);
    for (const d of DEVICES.filter((x) => !x.touch)) assert.equal(pick(d), VIEWS.OVERVIEW, d.name);
  });

  test("no desktop a vista geral é idêntica ao enquadramento original", () => {
    for (const d of DEVICES.filter((x) => !x.touch)) {
      const framing = computeFraming({ ...d, view: VIEWS.OVERVIEW, boxes: BOXES, obstacles: OBSTACLES.wide(d.width, d.height) });
      assert.deepEqual(framing, legacyFraming(d.width, d.height), d.name);
    }
  });

  test("um painel sobre o caderno faz a vista geral reenquadrar a mesa", () => {
    const d = { width: 1024, height: 700 };
    const covering = [{ x0: 0, y0: 0, x1: 500, y1: 200 }];
    const framing = computeFraming({ ...d, view: VIEWS.OVERVIEW, boxes: BOXES, obstacles: covering });
    assert.notDeepEqual(framing, legacyFraming(d.width, d.height));
    const screen = toScreen(framing, d, BOXES.content);
    assert.ok(screen.y0 >= 200 - 1, "a mesa começa abaixo do painel");
  });

  test("nas vistas aproximadas a foto cobre a área livre (sem faixas vazias)", () => {
    for (const d of DEVICES) {
      for (const view of [VIEWS.CALCULATOR, VIEWS.NOTEBOOK]) {
        const obstacles = OBSTACLES[d.ui](d.width, d.height);
        const framing = computeFraming({ ...d, view, boxes: BOXES, obstacles });
        const r = availableRect(framing, d.width, d.height, insetsFromObstacles(obstacles, d.width, d.height));
        if (r.x1 - r.x0 <= IMAGE_WIDTH && r.y1 - r.y0 <= IMAGE_HEIGHT) {
          assert.ok(containsBox({ x0: 0, y0: 0, x1: IMAGE_WIDTH, y1: IMAGE_HEIGHT }, r), `${d.name} · ${view}`);
        }
      }
    }
  });

  test("sem distorção: largura e altura usam a mesma escala", () => {
    const d = { width: 390, height: 844 };
    const framing = computeFraming({ ...d, view: VIEWS.CALCULATOR, boxes: BOXES });
    const a = imageToScreen(framing, d.width, d.height, 0, 0);
    const b = imageToScreen(framing, d.width, d.height, 100, 100);
    assert.ok(Math.abs((b.x - a.x) - (b.y - a.y)) < 1e-9);
  });

  test("tamanhos inválidos não quebram o enquadramento", () => {
    const framing = computeFraming({ width: 0, height: 0, view: VIEWS.CALCULATOR, boxes: BOXES });
    assert.ok(Number.isFinite(framing.scale) && framing.scale > 0);
  });
});

describe("faixas reservadas pela interface", () => {
  test("barra no topo reserva o topo; barra na base reserva a base", () => {
    const insets = insetsFromObstacles(OBSTACLES.phone(390, 844), 390, 844);
    assert.equal(insets.top, 92);
    assert.equal(insets.bottom, 64);
    assert.equal(insets.left, 0);
    assert.equal(insets.right, 0);
  });

  test("colunas laterais reservam as laterais (celular deitado)", () => {
    const insets = insetsFromObstacles(OBSTACLES.landscape(844, 390), 844, 390);
    assert.equal(insets.left, 196);
    assert.equal(insets.right, 68);
    assert.equal(insets.top, 0);
  });

  test("os painéis nunca reservam mais de 60% da tela", () => {
    const insets = insetsFromObstacles([{ x0: 0, y0: 0, x1: 400, y1: 500 }, { x0: 0, y0: 300, x1: 400, y1: 600 }], 400, 600);
    assert.ok(insets.top + insets.bottom <= 600 * 0.6 + 1e-9);
  });

  test("a área livre corresponde às faixas reservadas", () => {
    const d = { width: 390, height: 844 };
    const obstacles = OBSTACLES.phone(d.width, d.height);
    const framing = computeFraming({ ...d, view: VIEWS.CALCULATOR, boxes: BOXES, obstacles });
    const area = availableRect(framing, d.width, d.height, insetsFromObstacles(obstacles, d.width, d.height));
    assert.ok(containsBox(area, BOXES.calculator));
  });
});

describe("utilitários", () => {
  test("lerpFraming vai do início ao fim", () => {
    const a = { cx: 0, cy: 0, scale: 1 };
    const b = { cx: 100, cy: 50, scale: 4 };
    assert.deepEqual(lerpFraming(a, b, 0), a);
    const end = lerpFraming(a, b, 1);
    assert.ok(Math.abs(end.scale - 4) < 1e-9 && end.cx === 100 && end.cy === 50);
    assert.ok(Math.abs(lerpFraming(a, b, 0.5).scale - 2) < 1e-9, "zoom interpolado em escala logarítmica");
  });

  test("classe de tela segue os limites das media queries", () => {
    assert.equal(viewportClass(390, 844), "phone");
    assert.equal(viewportClass(844, 390), "phone");
    assert.equal(viewportClass(768, 1024), "tablet");
    assert.equal(viewportClass(1366, 768), "desktop");
  });
});
