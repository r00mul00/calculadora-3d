import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  HistoryStore,
  HISTORY_STORAGE_KEY,
  DEFAULT_HISTORY_LIMIT,
  MAX_HISTORY_LIMIT,
  createEntry,
  createMemoryStorage,
  isValidEntry,
  formatExpression,
} from "../src/history.js";
import { Calculator } from "../src/calculator.js";

function fakeClock(start = Date.UTC(2026, 11, 8, 12, 0, 0), step = 1000) {
  let t = start;
  const now = () => t;
  now.advance = (ms = step) => { t += ms; };
  return now;
}

function makeStore(options = {}) {
  const storage = options.storage ?? createMemoryStorage();
  const now = options.now ?? fakeClock();
  let n = 0;
  const store = new HistoryStore({ storage, now, idFactory: () => `id-${++n}`, ...options });
  return { store, storage, now };
}

const calc = (a, operator, b, result, extra = {}) => ({ a, operator, b, result, error: result === null, ...extra });

describe("registro de cálculos", () => {
  test("cria o registro com expressão, resultado, data, horário e tipo", () => {
    const timestamp = new Date(2026, 11, 8, 9, 5, 7).getTime();
    const entry = createEntry(calc(12, "+", 30, 42), timestamp, "a1");
    assert.equal(entry.id, "a1");
    assert.equal(entry.expression, "12 + 30");
    assert.equal(entry.result, "42");
    assert.equal(entry.value, 42);
    assert.equal(entry.type, "addition");
    assert.equal(entry.typeLabel, "Soma");
    assert.equal(entry.date, "08/12/2026");
    assert.equal(entry.time, "09:05:07");
    assert.equal(entry.timestamp, timestamp);
    assert.deepEqual(entry.operands, { a: 12, operator: "+", b: 30 });
    assert.ok(isValidEntry(entry));
  });

  test("identifica os tipos de operação", () => {
    assert.equal(createEntry(calc(9, "-", 4, 5)).typeLabel, "Subtração");
    assert.equal(createEntry(calc(6, "*", 7, 42)).typeLabel, "Multiplicação");
    assert.equal(createEntry(calc(8, "/", 2, 4)).typeLabel, "Divisão");
    assert.equal(createEntry(calc(200, "*", 0.15, 30, { percent: true })).typeLabel, "Porcentagem");
  });

  test("formata operandos negativos e símbolos", () => {
    assert.equal(formatExpression(5, "-", -3), "5 − (−3)");
    assert.equal(formatExpression(-2, "*", 4), "−2 × 4");
    assert.equal(formatExpression(1, "/", 3), "1 ÷ 3");
  });

  test("registra divisão por zero como erro, sem valor reutilizável", () => {
    const entry = createEntry(calc(8, "/", 0, null));
    assert.equal(entry.result, "Erro");
    assert.equal(entry.value, null);
    assert.equal(entry.error, true);
    assert.ok(isValidEntry(entry));
  });

  test("recusa cálculos inválidos", () => {
    assert.equal(createEntry(null), null);
    assert.equal(createEntry(calc(1, "^", 2, 3)), null);
    assert.equal(createEntry(calc(Number.NaN, "+", 2, 3)), null);
    assert.equal(createEntry(calc(1, "+", 2, Infinity)), null);
    const { store } = makeStore();
    assert.equal(store.add({ foo: 1 }), null);
    assert.equal(store.size, 0);
  });

  test("os mais recentes vêm primeiro", () => {
    const { store, now } = makeStore();
    store.add(calc(1, "+", 1, 2));
    now.advance();
    store.add(calc(2, "+", 2, 4));
    now.advance();
    store.add(calc(3, "+", 3, 6));
    assert.deepEqual(store.entries.map((e) => e.result), ["6", "4", "2"]);
  });

  test("registra cada = de uma sessão real da calculadora", () => {
    const { store, now } = makeStore();
    const calculator = new Calculator();
    const press = (...keys) => {
      for (const key of keys) {
        const before = calculator.calculationCount;
        calculator.press(key);
        if (calculator.calculationCount !== before) {
          store.add(calculator.lastCalculation);
          now.advance();
        }
      }
    };
    press("key_2", "key_add", "key_3", "key_equal");
    press("key_equal");
    press("key_8", "key_div", "key_0", "key_equal");
    assert.deepEqual(store.entries.map((e) => `${e.expression} = ${e.result}`), [
      "8 ÷ 0 = Erro",
      "5 + 3 = 8",
      "2 + 3 = 5",
    ]);
  });
});

describe("prevenção de duplicados", () => {
  test("o mesmo evento (mesmo seq e origem) não é registrado duas vezes", () => {
    const { store, now } = makeStore();
    const event = calc(2, "+", 3, 5, { seq: 7, source: "aba" });
    assert.ok(store.add(event));
    now.advance(5000);
    assert.equal(store.add(event), null);
    assert.equal(store.size, 1);
  });

  test("a mesma conta repetida em poucos milissegundos é ignorada", () => {
    const now = fakeClock(Date.UTC(2026, 0, 1), 0);
    const { store } = makeStore({ now, dedupeWindowMs: 400 });
    assert.ok(store.add(calc(2, "+", 3, 5, { seq: 1 })));
    now.advance(100);
    assert.equal(store.add(calc(2, "+", 3, 5, { seq: 2 })), null);
    now.advance(500);
    assert.ok(store.add(calc(2, "+", 3, 5, { seq: 3 })), "fora da janela é um novo cálculo");
    assert.equal(store.size, 2);
  });

  test("contas diferentes em sequência rápida são todas registradas", () => {
    const now = fakeClock(Date.UTC(2026, 0, 1), 0);
    const { store } = makeStore({ now });
    store.add(calc(2, "+", 3, 5, { seq: 1 }));
    now.advance(10);
    store.add(calc(5, "+", 3, 8, { seq: 2, repeat: true }));
    assert.equal(store.size, 2);
  });
});

describe("exclusão", () => {
  test("remove um registro individual", () => {
    const { store, now } = makeStore();
    const a = store.add(calc(1, "+", 1, 2));
    now.advance();
    const b = store.add(calc(2, "+", 2, 4));
    assert.equal(store.remove(a.id), true);
    assert.deepEqual(store.entries.map((e) => e.id), [b.id]);
    assert.equal(store.remove("nao-existe"), false);
  });

  test("limpa todo o histórico", () => {
    const { store, storage, now } = makeStore();
    store.add(calc(1, "+", 1, 2));
    now.advance();
    store.add(calc(2, "+", 2, 4));
    assert.equal(store.clear(), true);
    assert.equal(store.size, 0);
    assert.deepEqual(JSON.parse(storage.getItem(HISTORY_STORAGE_KEY)).entries, []);
    assert.equal(store.clear(), false);
  });

  test("avisa os ouvintes a cada mudança", () => {
    const { store, now } = makeStore();
    const reasons = [];
    store.subscribe((_, reason) => reasons.push(reason));
    const entry = store.add(calc(1, "+", 1, 2));
    now.advance();
    store.remove(entry.id);
    store.add(calc(3, "+", 3, 6));
    store.clear();
    assert.deepEqual(reasons, ["add", "remove", "add", "clear"]);
  });

  test("um ouvinte com erro não interrompe o histórico", () => {
    const { store } = makeStore();
    const original = console.error;
    console.error = () => {};
    try {
      store.subscribe(() => { throw new Error("falha na interface"); });
      assert.ok(store.add(calc(1, "+", 1, 2)));
      assert.equal(store.size, 1);
    } finally {
      console.error = original;
    }
  });
});

describe("persistência no LocalStorage", () => {
  test("grava a cada mudança e recupera em uma nova instância (recarregar a página)", () => {
    const storage = createMemoryStorage();
    const first = makeStore({ storage }).store;
    first.add(calc(6, "*", 7, 42));
    const second = new HistoryStore({ storage });
    assert.equal(second.size, 1);
    assert.equal(second.entries[0].expression, "6 × 7");
    assert.equal(second.entries[0].result, "42");
    assert.equal(second.lastLoadIssue, null);
  });

  test("o formato salvo tem versão, limite e registros", () => {
    const { store, storage } = makeStore();
    store.add(calc(1, "+", 1, 2));
    const saved = JSON.parse(storage.getItem(HISTORY_STORAGE_KEY));
    assert.equal(saved.version, 1);
    assert.equal(saved.limit, DEFAULT_HISTORY_LIMIT);
    assert.equal(saved.entries.length, 1);
  });

  test("conteúdo ilegível é substituído por um histórico vazio", () => {
    const storage = createMemoryStorage({ [HISTORY_STORAGE_KEY]: "{isto não é json" });
    const store = new HistoryStore({ storage });
    assert.equal(store.size, 0);
    assert.equal(store.lastLoadIssue, "corrupted");
    assert.deepEqual(JSON.parse(storage.getItem(HISTORY_STORAGE_KEY)).entries, []);
  });

  test("registros inválidos e ids repetidos são descartados; os válidos ficam", () => {
    const good = createEntry(calc(2, "+", 2, 4), Date.UTC(2026, 0, 1), "ok-1");
    const storage = createMemoryStorage({
      [HISTORY_STORAGE_KEY]: JSON.stringify({
        version: 1,
        entries: [good, { id: "x", expression: 5 }, null, "lixo", { ...good }, { ...good, id: "bad", type: "raiz" }],
      }),
    });
    const store = new HistoryStore({ storage });
    assert.deepEqual(store.entries.map((e) => e.id), ["ok-1"]);
    assert.equal(store.lastLoadIssue, "invalid-entries");
    assert.equal(JSON.parse(storage.getItem(HISTORY_STORAGE_KEY)).entries.length, 1);
  });

  test("aceita o formato antigo (lista simples) e reordena por data", () => {
    const older = createEntry(calc(1, "+", 1, 2), 1000, "old");
    const newer = createEntry(calc(2, "+", 2, 4), 2000, "new");
    const storage = createMemoryStorage({ [HISTORY_STORAGE_KEY]: JSON.stringify([older, newer]) });
    const store = new HistoryStore({ storage });
    assert.deepEqual(store.entries.map((e) => e.id), ["new", "old"]);
  });

  test("funciona só em memória quando o armazenamento falha", () => {
    const broken = {
      getItem() { throw new Error("SecurityError"); },
      setItem() { throw new Error("SecurityError"); },
      removeItem() {},
    };
    const store = new HistoryStore({ storage: broken });
    assert.ok(store.add(calc(1, "+", 1, 2)));
    assert.equal(store.size, 1);
    assert.equal(store.persistent, false);
  });

  test("ao estourar a cota, mantém a metade mais recente", () => {
    let writes = 0;
    const storage = createMemoryStorage();
    const limited = {
      getItem: (k) => storage.getItem(k),
      removeItem: (k) => storage.removeItem(k),
      setItem(k, v) {
        writes += 1;
        if (JSON.parse(v).entries.length > 4) throw new Error("QuotaExceededError");
        storage.setItem(k, v);
      },
    };
    const now = fakeClock();
    const store = new HistoryStore({ storage: limited, now });
    for (let i = 1; i <= 6; i++) {
      store.add(calc(i, "+", i, i * 2));
      now.advance();
    }
    assert.ok(writes > 6);
    assert.ok(store.size <= 4);
    assert.equal(store.entries[0].result, "12", "o registro mais novo é mantido");
    assert.equal(store.persistent, true);
  });

  test("sync recarrega mudanças feitas em outra aba", () => {
    const storage = createMemoryStorage();
    const tabA = makeStore({ storage }).store;
    const tabB = new HistoryStore({ storage });
    tabA.add(calc(9, "-", 4, 5));
    assert.equal(tabB.size, 0);
    tabB.sync();
    assert.equal(tabB.size, 1);
  });
});

describe("limite de registros", () => {
  test("descarta os mais antigos acima do limite", () => {
    const { store, now } = makeStore({ limit: 3 });
    for (let i = 1; i <= 5; i++) {
      store.add(calc(i, "+", 0, i));
      now.advance();
    }
    assert.deepEqual(store.entries.map((e) => e.result), ["5", "4", "3"]);
  });

  test("o limite é configurável, salvo e restaurado", () => {
    const { store, storage, now } = makeStore();
    for (let i = 1; i <= 5; i++) {
      store.add(calc(i, "+", 0, i));
      now.advance();
    }
    store.setLimit(2);
    assert.equal(store.size, 2);
    const reloaded = new HistoryStore({ storage });
    assert.equal(reloaded.limit, 2);
    assert.equal(reloaded.size, 2);
  });

  test("limites fora da faixa são ajustados", () => {
    const { store } = makeStore();
    assert.equal(store.setLimit(0), 1);
    assert.equal(store.setLimit(10_000), MAX_HISTORY_LIMIT);
    assert.equal(store.setLimit("abc"), DEFAULT_HISTORY_LIMIT);
  });
});
