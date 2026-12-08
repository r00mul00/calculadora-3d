import { test } from "node:test";
import assert from "node:assert/strict";
import { isTypingTarget } from "../src/interaction.js";

const el = (tagName, extra = {}) => ({ tagName, getAttribute: (n) => extra[n] ?? null, ...extra });

test("campos de formulário recebem todas as teclas", () => {
  assert.equal(isTypingTarget(el("INPUT"), "5"), true);
  assert.equal(isTypingTarget(el("SELECT"), "Enter"), true);
  assert.equal(isTypingTarget(el("TEXTAREA"), "+"), true);
  assert.equal(isTypingTarget(el("DIV", { isContentEditable: true }), "1"), true);
});

test("botões ficam com Enter, Espaço e Esc; dígitos vão para a calculadora", () => {
  assert.equal(isTypingTarget(el("BUTTON"), "Enter"), true);
  assert.equal(isTypingTarget(el("BUTTON"), " "), true);
  assert.equal(isTypingTarget(el("BUTTON"), "Escape"), true);
  assert.equal(isTypingTarget(el("BUTTON"), "7"), false);
  assert.equal(isTypingTarget(el("DIV", { role: "button" }), "Enter"), true);
});

test("teclas na página ou no canvas vão para a calculadora", () => {
  assert.equal(isTypingTarget(el("BODY"), "Enter"), false);
  assert.equal(isTypingTarget(el("CANVAS"), "Escape"), false);
  assert.equal(isTypingTarget(null, "1"), false);
});
