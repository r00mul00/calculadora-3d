import { roundResult } from "./calculator.js";

export const PAGE_HEADINGS = {
  left: "Exercícios",
};

export const EXERCISE_COUNT = 11;

const formatHundredths = (hundredths) => (hundredths / 100).toFixed(2).replace(".", ",");

const GENERATORS = {
  add: (randInt) => {
    const a = randInt(10, 999);
    const b = randInt(10, 999);
    return { expression: `${a} + ${b}`, expected: a + b };
  },

  sub: (randInt) => {
    const a = randInt(100, 1999);
    const b = randInt(10, a - 1);
    return { expression: `${a} − ${b}`, expected: a - b };
  },

  mul: (randInt) => {
    const a = randInt(2, 30);
    const b = randInt(2, 15);
    return { expression: `${a} × ${b}`, expected: a * b };
  },

  div: (randInt) => {
    const divisor = randInt(2, 12);
    const quotient = randInt(2, 50);
    return { expression: `${divisor * quotient} ÷ ${divisor}`, expected: quotient };
  },

  percent: (randInt, pick) => {
    const rate = pick([5, 10, 15, 20, 25, 50]);
    const base = randInt(4, 40) * 10;
    return { expression: `${rate}% de ${base}`, expected: (rate * base) / 100 };
  },

  decimal: (randInt) => {
    const a = randInt(10, 990);
    const b = randInt(10, 990);
    return {
      expression: `${formatHundredths(a)} + ${formatHundredths(b)}`,
      expected: (a + b) / 100,
    };
  },

  combined: (randInt) => {
    const a = randInt(2, 12);
    const b = randInt(2, 12);
    const c = randInt(1, 50);
    return { expression: `${a} × ${b} + ${c}`, expected: a * b + c };
  },
};

export const EXERCISE_KINDS = Object.freeze(Object.keys(GENERATORS));

export function generateExercises(count = EXERCISE_COUNT, random = Math.random) {
  const randInt = (min, max) => min + Math.floor(random() * (max - min + 1));
  const pick = (list) => list[randInt(0, list.length - 1)];

  return Array.from({ length: count }, (_, index) => {
    const kind = pick(EXERCISE_KINDS);
    return createExercise(index + 1, kind, GENERATORS[kind](randInt, pick));
  });
}

export function createExercise(number, kind, { expression, expected }) {
  return Object.freeze({
    number,
    kind,
    expression,
    label: `${number}) ${expression} =`,
    expected: roundResult(expected),
  });
}
