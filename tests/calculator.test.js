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

const press = (calc, keys) => keys.forEach((k) => calc.press(k));

test("= registra o cálculo concluído", () => {
  const calc = new Calculator();
  press(calc, [...digits("12"), "key_add", ...digits("30"), "key_equal"]);
  assert.equal(calc.calculationCount, 1);
  const c = calc.lastCalculation;
  assert.deepEqual(
    { a: c.a, operator: c.operator, b: c.b, result: c.result, text: c.text, repeat: c.repeat, error: c.error },
    { a: 12, operator: "+", b: 30, result: 42, text: "42", repeat: false, error: false },
  );
});

test("repetir o = gera um novo registro marcado como repetição", () => {
  const calc = new Calculator();
  press(calc, [...digits("2"), "key_add", ...digits("3"), "key_equal", "key_equal"]);
  assert.equal(calc.calculationCount, 2);
  assert.equal(calc.lastCalculation.repeat, true);
  assert.equal(calc.lastCalculation.a, 5);
  assert.equal(calc.lastCalculation.text, "8");
});

test("= sem operação não gera registro; operadores encadeados só registram no =", () => {
  const calc = new Calculator();
  press(calc, [...digits("7"), "key_equal"]);
  assert.equal(calc.calculationCount, 0);
  press(calc, ["key_add", ...digits("3"), "key_mul", ...digits("2")]);
  assert.equal(calc.calculationCount, 0);
  calc.press("key_equal");
  assert.equal(calc.calculationCount, 1);
  assert.equal(calc.lastCalculation.text, "20");
});

test("divisão por zero registra um cálculo com erro", () => {
  const calc = new Calculator();
  press(calc, [...digits("8"), "key_div", ...digits("0"), "key_equal"]);
  assert.equal(calc.lastCalculation.error, true);
  assert.equal(calc.lastCalculation.text, ERROR_TEXT);
  assert.equal(calc.lastCalculation.result, null);
});

test("operando vindo do % é identificado como porcentagem", () => {
  const calc = new Calculator();
  press(calc, [...digits("200"), "key_mul", ...digits("15"), "key_percent", "key_equal"]);
  assert.equal(calc.state.text, "30");
  assert.equal(calc.lastCalculation.percent, true);
  press(calc, [...digits("2"), "key_add", ...digits("2"), "key_equal"]);
  assert.equal(calc.lastCalculation.percent, false);
});

test("loadValue coloca um resultado do histórico no visor e o usa como operando", () => {
  const calc = new Calculator();
  assert.equal(calc.loadValue(168), true);
  assert.equal(calc.state.text, "168");
  press(calc, ["key_add", ...digits("621"), "key_equal"]);
  assert.equal(calc.state.text, "789");

  const pending = new Calculator();
  press(pending, [...digits("10"), "key_mul"]);
  pending.loadValue(4);
  pending.press("key_equal");
  assert.equal(pending.state.text, "40", "mantém a operação pendente");

  const typing = new Calculator();
  typing.loadValue(5);
  press(typing, digits("9"));
  assert.equal(typing.state.text, "9", "digitar substitui o valor carregado");
});

test("loadValue sai do estado de erro e recusa valores inválidos", () => {
  const calc = new Calculator();
  press(calc, [...digits("1"), "key_div", ...digits("0"), "key_equal"]);
  assert.equal(calc.state.error, true);
  assert.equal(calc.loadValue(3), true);
  assert.equal(calc.state.text, "3");
  assert.equal(calc.loadValue(Number.NaN), false);
  assert.equal(calc.loadValue("3"), false);
  assert.equal(calc.loadValue(1e120), false);
});

test("loadExpression prepara a conta e o = a conclui", () => {
  const calc = new Calculator();
  assert.equal(calc.loadExpression(12, "*", 4), true);
  assert.equal(calc.state.text, "4");
  assert.equal(calc.state.operator, "*");
  calc.press("key_equal");
  assert.equal(calc.state.text, "48");
  assert.equal(calc.loadExpression(1, "^", 2), false);
});
