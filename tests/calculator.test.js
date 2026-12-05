import { test } from "node:test";
import assert from "node:assert/strict";
import { Calculator, formatNumber, roundResult, ERROR_TEXT } from "../src/calculator.js";

function run(keys) {
  const calc = new Calculator();
  for (const key of keys) calc.press(key);
  return calc.state.text;
}

const digits = (s) => [...s].map((c) => (c === "." ? "key_dot" : c === "-" ? "key_sign" : `key_${c}`));

test("entrada de dígitos e zero à esquerda", () => {
  assert.equal(run(["key_0", "key_0", "key_7"]), "7");
  assert.equal(run(digits("1234")), "1234");
});

test("decimais", () => {
  assert.equal(run(digits("3.5")), "3.5");
  assert.equal(run(["key_dot"]), "0.");
  assert.equal(run(["key_dot", "key_dot", "key_2"]), "0.2");
});

test("adição, subtração, multiplicação e divisão", () => {
  assert.equal(run([...digits("2"), "key_add", ...digits("3"), "key_equal"]), "5");
  assert.equal(run([...digits("9"), "key_sub", ...digits("4"), "key_equal"]), "5");
  assert.equal(run([...digits("6"), "key_mul", ...digits("7"), "key_equal"]), "42");
  assert.equal(run([...digits("8"), "key_div", ...digits("2"), "key_equal"]), "4");
});

test("decimais nas operações e arredondamento de ponto flutuante", () => {
  assert.equal(run([...digits("0.1"), "key_add", ...digits("0.2"), "key_equal"]), "0.3");
  assert.equal(run([...digits("1.5"), "key_mul", ...digits("4"), "key_equal"]), "6");
});

test("operações consecutivas usam o resultado parcial", () => {
  assert.equal(run([...digits("2"), "key_add", ...digits("3"), "key_mul", ...digits("4"), "key_equal"]), "20");
});

test("trocar de operador antes de digitar substitui o operador", () => {
  assert.equal(run([...digits("5"), "key_add", "key_mul", ...digits("2"), "key_equal"]), "10");
});

test("'=' sem segundo operando usa o próprio valor", () => {
  assert.equal(run([...digits("5"), "key_add", "key_equal"]), "10");
});

test("'=' repetido repete a última operação", () => {
  assert.equal(run([...digits("2"), "key_mul", ...digits("3"), "key_equal", "key_equal"]), "18");
});

test("alteração de sinal", () => {
  assert.equal(run([...digits("5"), "key_sign"]), "-5");
  assert.equal(run([...digits("5"), "key_sign", "key_sign"]), "5");
  assert.equal(run(["key_sign"]), "-0");
  assert.equal(run(["key_sign", ...digits("12")]), "-12");
  assert.equal(run([...digits("2"), "key_sub", ...digits("5"), "key_sign", "key_equal"]), "7");
  assert.equal(run([...digits("5"), "key_add", ...digits("3"), "key_equal", "key_sign"]), "-8");
});

test("apagar último dígito (DEL)", () => {
  assert.equal(run([...digits("123"), "key_del"]), "12");
  assert.equal(run([...digits("5"), "key_del"]), "0");
  assert.equal(run([...digits("-12"), "key_del"]), "-1");
  assert.equal(run([...digits("1.5"), "key_del", "key_del"]), "1");
});

test("limpar (ON/C) zera tudo", () => {
  assert.equal(run([...digits("9"), "key_add", ...digits("4"), "key_clear"]), "0");
});

test("porcentagem sem operação", () => {
  assert.equal(run([...digits("50"), "key_percent"]), "0.5");
});

test("porcentagem com soma/subtração usa o acumulador", () => {
  assert.equal(run([...digits("200"), "key_add", ...digits("10"), "key_percent", "key_equal"]), "220");
  assert.equal(run([...digits("200"), "key_sub", ...digits("10"), "key_percent", "key_equal"]), "180");
});

test("porcentagem com multiplicação/divisão usa o valor digitado", () => {
  assert.equal(run([...digits("200"), "key_mul", ...digits("10"), "key_percent", "key_equal"]), "20");
});

test("divisão por zero mostra erro", () => {
  const calc = new Calculator();
  for (const k of [...digits("5"), "key_div", "key_0", "key_equal"]) calc.press(k);
  assert.equal(calc.state.text, ERROR_TEXT);
  assert.equal(calc.state.error, true);
});

test("após erro só a tecla de limpar tem efeito", () => {
  const calc = new Calculator();
  for (const k of [...digits("5"), "key_div", "key_0", "key_equal"]) calc.press(k);
  assert.equal(calc.press("key_7"), false);
  assert.equal(calc.state.text, ERROR_TEXT);
  calc.press("key_clear");
  assert.equal(calc.state.text, "0");
  assert.equal(calc.state.error, false);
});

test("divisão por zero no meio de uma cadeia também gera erro", () => {
  assert.equal(run([...digits("5"), "key_div", "key_0", "key_mul", ...digits("2"), "key_equal"]), ERROR_TEXT);
});

test("números muito grandes usam notação científica", () => {
  assert.equal(formatNumber(1.5e12), "1.5E12");
  assert.equal(formatNumber(2.25e-8), "2.25E-8");
  assert.equal(formatNumber(123456789), "123456789");
});

test("entrada é limitada a 12 dígitos", () => {
  assert.equal(run(digits("1234567890123456")), "123456789012");
});

test("resultado acima de 1e99 gera erro de overflow", () => {
  const calc = new Calculator();
  for (const k of digits("999999999999")) calc.press(k);
  calc.press("key_mul");
  for (const k of digits("999999999999")) calc.press(k);
  calc.press("key_equal");
  assert.notEqual(calc.state.text, ERROR_TEXT);
  for (let i = 0; i < 8; i++) {
    calc.press("key_mul");
    for (const k of digits("999999999999")) calc.press(k);
    calc.press("key_equal");
  }
  assert.equal(calc.state.text, ERROR_TEXT);
});

test("notação científica aparece para números acima de 1e12", () => {
  assert.equal(run([...digits("999999999999"), "key_add", "key_1", "key_equal"]), "1E12");
});

test("roundResult rejeita valores não finitos", () => {
  assert.throws(() => roundResult(Infinity));
  assert.throws(() => roundResult(NaN));
});

test("teclas desconhecidas são ignoradas", () => {
  const calc = new Calculator();
  assert.equal(calc.press("key_inexistente"), false);
  assert.equal(calc.state.text, "0");
});
