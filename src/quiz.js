import { ERROR_TEXT } from "./calculator.js";

export const DEFAULT_MAX_ATTEMPTS = 2;

export const STATUS = Object.freeze({
  PENDING: "pending",
  CORRECT: "correct",
  INCORRECT: "incorrect",
});

export const RESULT = Object.freeze({
  CORRECT: "correct",
  INCORRECT: "incorrect",
  DUPLICATE: "duplicate",
  COMPLETE: "complete",
  INVALID: "invalid",
});

const RELATIVE_TOLERANCE = 1e-9;

export function parseAnswer(text) {
  if (typeof text === "number") return Number.isFinite(text) ? text : null;
  if (typeof text !== "string") return null;
  const clean = text.trim().replace(/−/g, "-").replace(",", ".");
  if (!clean || clean === ERROR_TEXT) return null;
  if (!/^-?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

export function isCorrectAnswer(text, expected) {
  const value = parseAnswer(text);
  if (value === null || typeof expected !== "number" || !Number.isFinite(expected)) return false;
  return Math.abs(value - expected) <= RELATIVE_TOLERANCE * Math.max(1, Math.abs(expected));
}

function answerKey(text) {
  const value = parseAnswer(text);
  if (value !== null) return `n:${value === 0 ? 0 : value}`;
  return `t:${String(text).trim()}`;
}

export class ExerciseSession {
  constructor(exercises, { maxAttempts = DEFAULT_MAX_ATTEMPTS } = {}) {
    if (!Array.isArray(exercises)) throw new TypeError("exercises deve ser uma lista");
    this.maxAttempts = Math.max(1, Math.floor(maxAttempts));
    this.exercises = exercises;
    this.states = exercises.map(() => ({
      answer: undefined,
      status: STATUS.PENDING,
      attempts: [],
      closed: false,
      credited: false,
    }));
    this.correctCount = 0;
    this.incorrectCount = 0;
  }

  get currentIndex() {
    return this.states.findIndex((state) => !state.closed);
  }

  get isComplete() {
    return this.currentIndex === -1;
  }

  get score() {
    const answered = this.states.filter((state) => state.closed).length;
    return {
      correct: this.correctCount,
      incorrect: this.incorrectCount,
      answered,
      total: this.exercises.length,
    };
  }

  attemptsLeft(index) {
    const state = this.states[index];
    if (!state) return 0;
    return Math.max(0, this.maxAttempts - state.attempts.length);
  }

  submit(text) {
    const index = this.currentIndex;
    if (index === -1) return { result: RESULT.COMPLETE, index: -1, score: this.score };
    if (typeof text !== "string" || !text.trim()) {
      return { result: RESULT.INVALID, index, score: this.score };
    }

    const state = this.states[index];
    const exercise = this.exercises[index];
    const key = answerKey(text);
    if (state.attempts.includes(key)) {
      return {
        result: RESULT.DUPLICATE,
        index,
        exercise,
        answer: text,
        attemptsLeft: this.attemptsLeft(index),
        score: this.score,
      };
    }

    state.attempts.push(key);
    state.answer = text;
    const correct = isCorrectAnswer(text, exercise.expected);
    if (correct) {
      state.status = STATUS.CORRECT;
      state.closed = true;
      if (!state.credited) {
        state.credited = true;
        this.correctCount += 1;
      }
    } else {
      state.status = STATUS.INCORRECT;
      this.incorrectCount += 1;
      if (state.attempts.length >= this.maxAttempts) state.closed = true;
    }

    return {
      result: correct ? RESULT.CORRECT : RESULT.INCORRECT,
      index,
      exercise,
      answer: text,
      attemptsLeft: this.attemptsLeft(index),
      canRetry: !correct && !state.closed,
      score: this.score,
    };
  }

  erase(index) {
    const state = this.states[index];
    if (!state || state.answer === undefined) return false;
    state.answer = undefined;
    state.status = STATUS.PENDING;
    state.attempts = [];
    state.closed = false;
    return true;
  }

  view() {
    const current = this.currentIndex;
    return this.exercises.map((exercise, index) => {
      const state = this.states[index];
      return {
        index,
        label: exercise.label,
        expression: exercise.expression,
        answer: state.answer,
        status: state.status,
        current: index === current,
        attempts: state.attempts.length,
        attemptsLeft: this.attemptsLeft(index),
      };
    });
  }
}
