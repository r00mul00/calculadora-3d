import * as THREE from "three";

const OPERATOR_SYMBOLS = { "+": "+", "-": "−", "*": "×", "/": "÷" };

const WIDTH = 1024;
const HEIGHT = 512;
const TEXT_MAX_WIDTH = 900;
const FONT_FAMILY = '"Courier New", Courier, monospace';

export class Lcd {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = this.canvas.getContext("2d");

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 4;

    this.lastKey = null;
    this.render({ text: "0", operator: null, error: false });
  }

  render({ text, operator, error }) {
    const key = `${text}|${operator}|${error}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const ctx = this.ctx;
    this.paintBackground();

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(24, 34, 20, 0.07)";
    ctx.font = `bold ${this.fitFontSize("888888888888", 130)}px ${FONT_FAMILY}`;
    ctx.fillText("888888888888", WIDTH - 60, HEIGHT / 2 + 12);

    ctx.fillStyle = "#1d2618";
    const size = this.fitFontSize(text, 200);
    ctx.font = `bold ${size}px ${FONT_FAMILY}`;
    ctx.fillText(text, WIDTH - 60, HEIGHT / 2 + 12);

    const symbol = OPERATOR_SYMBOLS[operator];
    if (symbol && !error) {
      ctx.textAlign = "left";
      ctx.font = `bold 64px ${FONT_FAMILY}`;
      ctx.fillStyle = "rgba(29, 38, 24, 0.85)";
      ctx.fillText(symbol, 60, 80);
    }

    this.texture.needsUpdate = true;
  }

  paintBackground() {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, "#cddbb9");
    gradient.addColorStop(1, "#b3c49c");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const glare = ctx.createLinearGradient(0, 0, WIDTH * 0.6, HEIGHT * 0.6);
    glare.addColorStop(0, "rgba(255,255,255,0.22)");
    glare.addColorStop(0.5, "rgba(255,255,255,0.0)");
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  fitFontSize(text, max) {
    let size = max;
    this.ctx.font = `bold ${size}px ${FONT_FAMILY}`;
    while (size > 40 && this.ctx.measureText(text).width > TEXT_MAX_WIDTH) {
      size -= 4;
      this.ctx.font = `bold ${size}px ${FONT_FAMILY}`;
    }
    return size;
  }

  dispose() {
    this.texture.dispose();
  }
}
