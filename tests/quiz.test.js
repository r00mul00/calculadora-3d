import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ExerciseSession, RESULT, STATUS, isCorrectAnswer, parseAnswer } from "../src/quiz.js";
import { createExercise, generateExercises } from "../src/exercises.js";
import { Calculator } from "../src/calculator.js";
import { HistoryStore, createMemoryStorage } from "../src/history.js";

const sheet = () => [
  createExercise(1, "add", { expression: "12 + 30", expected: 42 }),
  createExercise(2, "decimal", { expression: "0,10 + 0,20", expected: 0.3 }),
  createExercise(3, "div", { expression: "84 ÷ 7", expected: 12 }),
];

describe("leitura da resposta", () => {
  test("converte o texto do visor", () => {
    assert.equal(parseAnswer("579"), 579);
    assert.equal(parseAnswer("-12.5"), -12.5);
    assert.equal(parseAnswer("1.2E13"), 1.2e13);
    assert.equal(parseAnswer("−3"), -3);
    assert.equal(parseAnswer("Erro"), null);
    assert.equal(parseAnswer(""), null);
    assert.equal(parseAnswer("12abc"), null);
    assert.equal(parseAnswer(undefined), null);
  });

  test("compara com tolerância de ponto flutuante", () => {
    assert.ok(isCorrectAnswer("0.3", 0.1 + 0.2));
    assert.ok(isCorrectAnswer("42", 42));
    assert.ok(!isCorrectAnswer("42.01", 42));
    assert.ok(!isCorrectAnswer("Erro", 42));
  });
});

describe("validação de respostas corretas", () => {
  test("marca o exercício como correto e avança", () => {
    const session = new ExerciseSession(sheet());
    const outcome = session.submit("42");
    assert.equal(outcome.result, RESULT.CORRECT);
    assert.equal(outcome.index, 0);
    assert.equal(session.view()[0].status, STATUS.CORRECT);
    assert.equal(session.view()[0].answer, "42");
    assert.equal(session.currentIndex, 1);
    assert.equal(session.view()[1].current, true);
  });

  test("aceita respostas decimais equivalentes", () => {
    const session = new ExerciseSession(sheet());
    session.submit("42");
    assert.equal(session.submit("0.3").result, RESULT.CORRECT);
  });
});

describe("validação de respostas incorretas", () => {
  test("marca o erro e permite nova tentativa no mesmo exercício", () => {
    const session = new ExerciseSession(sheet());
    const outcome = session.submit("41");
    assert.equal(outcome.result, RESULT.INCORRECT);
    assert.equal(outcome.canRetry, true);
    assert.equal(outcome.attemptsLeft, 1);
    assert.equal(session.view()[0].status, STATUS.INCORRECT);
    assert.equal(session.currentIndex, 0, "continua no mesmo exercício");
  });

  test("a nova tentativa substitui a resposta e pode acertar", () => {
    const session = new ExerciseSession(sheet());
    session.submit("41");
    const outcome = session.submit("42");
    assert.equal(outcome.result, RESULT.CORRECT);
    assert.equal(session.view()[0].answer, "42");
    assert.deepEqual(session.score, { correct: 1, incorrect: 1, answered: 1, total: 3 });
  });

  test("sem tentativas restantes, o exercício fica errado e a folha avança", () => {
    const session = new ExerciseSession(sheet(), { maxAttempts: 2 });
    session.submit("1");
    const outcome = session.submit("2");
    assert.equal(outcome.result, RESULT.INCORRECT);
    assert.equal(outcome.canRetry, false);
    assert.equal(session.currentIndex, 1);
    assert.equal(session.view()[0].status, STATUS.INCORRECT);
  });

  test("'Erro' (divisão por zero) conta como resposta incorreta", () => {
    const session = new ExerciseSession(sheet());
    assert.equal(session.submit("Erro").result, RESULT.INCORRECT);
  });

  test("resposta vazia é inválida e não altera nada", () => {
    const session = new ExerciseSession(sheet());
    assert.equal(session.submit("  ").result, RESULT.INVALID);
    assert.deepEqual(session.score, { correct: 0, incorrect: 0, answered: 0, total: 3 });
  });
});

describe("pontuação", () => {
  test("atualiza acertos, erros e concluídos", () => {
    const session = new ExerciseSession(sheet(), { maxAttempts: 1 });
    session.submit("42");
    session.submit("0.4");
    session.submit("12");
    assert.deepEqual(session.score, { correct: 2, incorrect: 1, answered: 3, total: 3 });
    assert.equal(session.isComplete, true);
  });

  test("com a folha concluída, novas respostas não pontuam", () => {
    const session = new ExerciseSession(sheet(), { maxAttempts: 1 });
    ["42", "0.3", "12"].forEach((a) => session.submit(a));
    const outcome = session.submit("99");
    assert.equal(outcome.result, RESULT.COMPLETE);
    assert.deepEqual(session.score, { correct: 3, incorrect: 0, answered: 3, total: 3 });
  });
});

describe("prevenção de pontuação duplicada", () => {
  test("a mesma resposta errada enviada de novo é rejeitada sem contar outro erro", () => {
    const session = new ExerciseSession(sheet());
    session.submit("41");
    const again = session.submit("41");
    assert.equal(again.result, RESULT.DUPLICATE);
    assert.equal(session.score.incorrect, 1);
    assert.equal(session.attemptsLeft(0), 1, "não gasta tentativa");
  });

  test("respostas numericamente iguais contam como a mesma resposta", () => {
    const session = new ExerciseSession(sheet());
    session.submit("41");
    assert.equal(session.submit("41.0").result, RESULT.DUPLICATE);
  });

  test("apagar e reescrever um acerto não soma outro ponto", () => {
    const session = new ExerciseSession(sheet());
    session.submit("42");
    assert.equal(session.erase(0), true);
    assert.equal(session.currentIndex, 0, "o exercício volta a aceitar resposta");
    assert.equal(session.view()[0].answer, undefined);
    const outcome = session.submit("42");
    assert.equal(outcome.result, RESULT.CORRECT);
    assert.equal(session.score.correct, 1);
  });

  test("apagar um exercício sem resposta não faz nada", () => {
    const session = new ExerciseSession(sheet());
    assert.equal(session.erase(1), false);
    assert.equal(session.erase(99), false);
  });
});

describe("exercícios gerados", () => {
  const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };

  test("cada exercício tem rótulo numerado e valor esperado", () => {
    const list = generateExercises(11, seeded(42));
    assert.equal(list.length, 11);
    list.forEach((exercise, i) => {
      assert.ok(exercise.label.startsWith(`${i + 1}) `));
      assert.ok(exercise.label.endsWith(" ="));
      assert.ok(Number.isFinite(exercise.expected));
    });
  });

  test("o valor esperado confere com a conta escrita, para todos os tipos", () => {
    const toNumber = (s) => Number(s.replace(",", "."));
    for (let seed = 1; seed <= 300; seed++) {
      for (const ex of generateExercises(5, seeded(seed))) {
        const e = ex.expression;
        let m;
        let value;
        if ((m = e.match(/^(\d+) × (\d+) \+ (\d+)$/))) value = m[1] * m[2] + Number(m[3]);
        else if ((m = e.match(/^(\d+)% de (\d+)$/))) value = (m[1] * m[2]) / 100;
        else if ((m = e.match(/^([\d,]+) \+ ([\d,]+)$/))) value = toNumber(m[1]) + toNumber(m[2]);
        else if ((m = e.match(/^(\d+) − (\d+)$/))) value = m[1] - m[2];
        else if ((m = e.match(/^(\d+) × (\d+)$/))) value = m[1] * m[2];
        else if ((m = e.match(/^(\d+) ÷ (\d+)$/))) value = m[1] / m[2];
        else assert.fail(`formato inesperado: ${e}`);
        assert.ok(Math.abs(value - ex.expected) < 1e-9, `${e} = ${ex.expected}`);
      }
    }
  });

  test("todos os exercícios podem ser resolvidos digitando na calculadora", () => {
    const keysFor = (text) => [...text].map((c) => (c === "." ? "key_dot" : `key_${c}`));
    const OPS = { "+": "key_add", "−": "key_sub", "×": "key_mul", "÷": "key_div" };
    for (let seed = 1; seed <= 200; seed++) {
      for (const ex of generateExercises(5, seeded(seed))) {
        const calculator = new Calculator();
        const tokens = ex.expression.replace(/,/g, ".").split(" ");
        let keys;
        if (ex.kind === "percent") {
          const [rate, , base] = tokens;
          keys = [...keysFor(base), "key_mul", ...keysFor(rate.replace("%", "")), "key_percent", "key_equal"];
        } else {
          keys = tokens.flatMap((t) => (OPS[t] ? [OPS[t]] : keysFor(t)));
          keys.push("key_equal");
        }
        keys.forEach((k) => calculator.press(k));
        assert.ok(isCorrectAnswer(calculator.state.text, ex.expected), `${ex.expression}: ${calculator.state.text}`);
      }
    }
  });
});

describe("integração: calculadora, histórico e caderno", () => {
  test("cada = registra no histórico e corrige o exercício; repetir o = não reenvia", () => {
    const exercises = [
      createExercise(1, "add", { expression: "2 + 3", expected: 5 }),
      createExercise(2, "mul", { expression: "4 × 4", expected: 16 }),
    ];
    const session = new ExerciseSession(exercises);
    const storage = createMemoryStorage();
    let t = 1_000_000;
    const history = new HistoryStore({ storage, now: () => (t += 1000) });
    const calculator = new Calculator();
    const outcomes = [];

    const press = (key) => {
      const before = calculator.calculationCount;
      calculator.press(key);
      if (calculator.calculationCount !== before) {
        const c = calculator.lastCalculation;
        history.add({ ...c, source: "teste" });
        if (!c.repeat) outcomes.push(session.submit(c.text).result);
      }
    };

    ["key_2", "key_add", "key_3", "key_equal"].forEach(press);
    press("key_equal");
    ["key_4", "key_mul", "key_4", "key_equal"].forEach(press);

    assert.deepEqual(outcomes, [RESULT.CORRECT, RESULT.CORRECT]);
    assert.deepEqual(session.score, { correct: 2, incorrect: 0, answered: 2, total: 2 });
    assert.deepEqual(history.entries.map((e) => e.result), ["16", "8", "5"]);
    assert.equal(new HistoryStore({ storage }).size, 3, "o histórico sobrevive a recarregar");
  });
});

describe("ON/C e nova folha", () => {
  test("ON/C limpa só a calculadora: questões, respostas e placar continuam", () => {
    const exercises = [
      createExercise(1, "add", { expression: "2 + 3", expected: 5 }),
      createExercise(2, "mul", { expression: "4 × 4", expected: 16 }),
    ];
    const session = new ExerciseSession(exercises);
    const calculator = new Calculator();
    const press = (key) => {
      const before = calculator.calculationCount;
      calculator.press(key);
      if (calculator.calculationCount !== before && !calculator.lastCalculation.repeat) {
        session.submit(calculator.lastCalculation.text);
      }
    };

    ["key_2", "key_add", "key_3", "key_equal"].forEach(press);
    ["key_4", "key_mul", "key_9"].forEach(press);
    press("key_clear");

    assert.equal(calculator.state.text, "0");
    assert.equal(calculator.state.operator, null, "operação pendente descartada");
    assert.equal(session.exercises, exercises, "mesmas questões");
    assert.equal(session.view()[0].answer, "5", "resposta mantida");
    assert.deepEqual(session.score, { correct: 1, incorrect: 0, answered: 1, total: 2 });

    ["key_4", "key_mul", "key_4", "key_equal"].forEach(press);
    assert.equal(session.view()[1].status, STATUS.CORRECT, "a resposta seguinte vai para o exercício 2");
  });

  test("ON/C também tira a calculadora do estado de erro sem afetar a folha", () => {
    const session = new ExerciseSession(sheet());
    const calculator = new Calculator();
    ["key_1", "key_div", "key_0", "key_equal"].forEach((k) => calculator.press(k));
    session.submit(calculator.lastCalculation.text);
    calculator.press("key_clear");
    assert.equal(calculator.state.error, false);
    assert.deepEqual(session.score, { correct: 0, incorrect: 1, answered: 0, total: 3 });
  });

  test("uma nova folha começa com exercícios novos e placar zerado", () => {
    const old = new ExerciseSession(sheet());
    old.submit("42");
    const fresh = new ExerciseSession(generateExercises());
    assert.deepEqual(fresh.score, { correct: 0, incorrect: 0, answered: 0, total: 11 });
    assert.equal(fresh.currentIndex, 0);
    assert.ok(fresh.view().every((item) => item.answer === undefined));
  });
});
