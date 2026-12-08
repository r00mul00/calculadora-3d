import { formatNumber } from "./calculator.js";

export const HISTORY_STORAGE_KEY = "calculadora3d:history:v1";
export const HISTORY_SCHEMA_VERSION = 1;
export const DEFAULT_HISTORY_LIMIT = 50;
export const HISTORY_LIMIT_OPTIONS = Object.freeze([20, 50, 100, 200]);
export const MIN_HISTORY_LIMIT = 1;
export const MAX_HISTORY_LIMIT = 500;

export const DEFAULT_DEDUPE_WINDOW_MS = 400;

export const OPERATION_TYPES = Object.freeze({
  addition: { label: "Soma", symbol: "+" },
  subtraction: { label: "Subtração", symbol: "−" },
  multiplication: { label: "Multiplicação", symbol: "×" },
  division: { label: "Divisão", symbol: "÷" },
  percentage: { label: "Porcentagem", symbol: "%" },
});

const OPERATOR_TYPE = Object.freeze({
  "+": "addition",
  "-": "subtraction",
  "*": "multiplication",
  "/": "division",
});

const OPERATORS = Object.keys(OPERATOR_TYPE);

export function clampLimit(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_HISTORY_LIMIT;
  return Math.min(MAX_HISTORY_LIMIT, Math.max(MIN_HISTORY_LIMIT, n));
}

function formatOperand(value) {
  const text = formatNumber(value);
  return value < 0 ? `(${text.replace("-", "−")})` : text;
}

export function formatExpression(a, operator, b) {
  const symbol = OPERATION_TYPES[OPERATOR_TYPE[operator]].symbol;
  const left = formatNumber(a).replace(/^-/, "−");
  return `${left} ${symbol} ${formatOperand(b)}`;
}

const pad = (n) => String(n).padStart(2, "0");

export function formatDate(date) {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatTime(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

let idCounter = 0;
function defaultId(timestamp) {
  idCounter = (idCounter + 1) % 1e6;
  const random = Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, "0");
  return `h${timestamp.toString(36)}-${idCounter.toString(36)}-${random}`;
}

export function createEntry(calculation, timestamp = Date.now(), id = defaultId(timestamp)) {
  if (!calculation || typeof calculation !== "object") return null;
  const { a, operator, b, result, error, percent } = calculation;
  if (!OPERATORS.includes(operator)) return null;
  if (![a, b].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const failed = Boolean(error) || result === null;
  if (!failed && (typeof result !== "number" || !Number.isFinite(result))) return null;

  const date = new Date(timestamp);
  const type = percent ? "percentage" : OPERATOR_TYPE[operator];
  return {
    id,
    expression: formatExpression(a, operator, b),
    result: failed ? "Erro" : formatNumber(result),
    value: failed ? null : result,
    operands: { a, operator, b },
    type,
    typeLabel: OPERATION_TYPES[type].label,
    error: failed,
    timestamp,
    date: formatDate(date),
    time: formatTime(date),
  };
}

export function isValidEntry(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  const { id, expression, result, value, operands, type, error, timestamp, date, time } = entry;
  if (typeof id !== "string" || !id) return false;
  if (typeof expression !== "string" || !expression) return false;
  if (typeof result !== "string" || !result) return false;
  if (typeof error !== "boolean") return false;
  if (error ? value !== null : typeof value !== "number" || !Number.isFinite(value)) return false;
  if (!OPERATION_TYPES[type]) return false;
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp <= 0) return false;
  if (typeof date !== "string" || typeof time !== "string") return false;
  if (!operands || typeof operands !== "object") return false;
  if (!OPERATORS.includes(operands.operator)) return false;
  if (![operands.a, operands.b].every((n) => typeof n === "number" && Number.isFinite(n))) return false;
  return true;
}

function sanitizeEntry(entry) {
  return {
    id: entry.id,
    expression: entry.expression,
    result: entry.result,
    value: entry.value,
    operands: { a: entry.operands.a, operator: entry.operands.operator, b: entry.operands.b },
    type: entry.type,
    typeLabel: OPERATION_TYPES[entry.type].label,
    error: entry.error,
    timestamp: entry.timestamp,
    date: entry.date,
    time: entry.time,
  };
}

export function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
    get size() { return data.size; },
  };
}

export function getBrowserStorage() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const probe = "__calculadora3d_probe__";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export class HistoryStore {
  constructor({
    storage = null,
    key = HISTORY_STORAGE_KEY,
    limit,
    dedupeWindowMs = DEFAULT_DEDUPE_WINDOW_MS,
    now = () => Date.now(),
    idFactory = defaultId,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.dedupeWindowMs = dedupeWindowMs;
    this.now = now;
    this.idFactory = idFactory;
    this.limit = DEFAULT_HISTORY_LIMIT;
    this.items = [];
    this.listeners = new Set();
    this.persistent = Boolean(storage);
    this.lastLoadIssue = null;
    this.lastAdded = null;

    this.load();
    if (limit !== undefined) this.setLimit(limit);
  }

  get entries() {
    return this.items.map((entry) => ({ ...entry, operands: { ...entry.operands } }));
  }

  get size() {
    return this.items.length;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(reason) {
    for (const listener of this.listeners) {
      try {
        listener(this.entries, reason);
      } catch (error) {
        console.error("[histórico] erro em um ouvinte", error);
      }
    }
  }

  load() {
    this.lastLoadIssue = null;
    if (!this.storage) return this.entries;

    let raw = null;
    try {
      raw = this.storage.getItem(this.key);
    } catch {
      this.persistent = false;
      this.lastLoadIssue = "unavailable";
      return this.entries;
    }
    if (raw === null || raw === undefined) {
      this.items = [];
      return this.entries;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.items = [];
      this.lastLoadIssue = "corrupted";
      this.save();
      return this.entries;
    }

    const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.entries) ? parsed.entries : null;
    if (!list) {
      this.items = [];
      this.lastLoadIssue = "corrupted";
      this.save();
      return this.entries;
    }
    if (parsed && !Array.isArray(parsed) && parsed.limit !== undefined) {
      this.limit = clampLimit(parsed.limit);
    }

    const seen = new Set();
    const valid = [];
    for (const entry of list) {
      if (!isValidEntry(entry) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      valid.push(sanitizeEntry(entry));
    }
    valid.sort((x, y) => y.timestamp - x.timestamp);
    const dropped = list.length - valid.length;
    this.items = valid.slice(0, this.limit);
    if (dropped > 0 || valid.length > this.limit) {
      this.lastLoadIssue = dropped > 0 ? "invalid-entries" : null;
      this.save();
    }
    return this.entries;
  }

  save() {
    if (!this.storage) return false;
    const payload = (items) => JSON.stringify({
      version: HISTORY_SCHEMA_VERSION,
      limit: this.limit,
      entries: items,
    });
    let items = this.items;
    while (true) {
      try {
        this.storage.setItem(this.key, payload(items));
        this.persistent = true;
        if (items !== this.items) this.items = items;
        return true;
      } catch {
        if (items.length <= 1) {
          this.persistent = false;
          return false;
        }
        items = items.slice(0, Math.ceil(items.length / 2));
      }
    }
  }

  add(calculation) {
    const timestamp = this.now();
    const entry = createEntry(calculation, timestamp, this.idFactory(timestamp));
    if (!entry) return null;

    const previous = this.lastAdded;
    if (previous) {
      const sameSource = calculation.seq !== undefined && previous.seq === calculation.seq
        && previous.source === calculation.source;
      const sameContent = previous.expression === entry.expression && previous.result === entry.result
        && timestamp - previous.timestamp < this.dedupeWindowMs;
      if (sameSource || sameContent) return null;
    }

    this.lastAdded = {
      seq: calculation.seq,
      source: calculation.source,
      expression: entry.expression,
      result: entry.result,
      timestamp,
    };
    this.items = [entry, ...this.items].slice(0, this.limit);
    this.save();
    this.emit("add");
    return { ...entry, operands: { ...entry.operands } };
  }

  get(id) {
    const entry = this.items.find((item) => item.id === id);
    return entry ? { ...entry, operands: { ...entry.operands } } : null;
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length === before) return false;
    this.save();
    this.emit("remove");
    return true;
  }

  clear() {
    const had = this.items.length > 0;
    this.items = [];
    this.lastAdded = null;
    this.save();
    if (had) this.emit("clear");
    return had;
  }

  setLimit(limit) {
    const next = clampLimit(limit);
    const changed = next !== this.limit;
    this.limit = next;
    const trimmed = this.items.length > next;
    if (trimmed) this.items = this.items.slice(0, next);
    if (changed || trimmed) {
      this.save();
      this.emit("limit");
    }
    return this.limit;
  }

  sync() {
    this.load();
    this.emit("sync");
    return this.entries;
  }
}
