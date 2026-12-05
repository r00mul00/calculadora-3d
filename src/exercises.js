export const PAGE_HEADINGS = {
  left: "Exercícios",
};

export const EXERCISE_COUNT = 11;

const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const pick = (list) => list[randInt(0, list.length - 1)];

const formatHundredths = (hundredths) => (hundredths / 100).toFixed(2).replace(".", ",");

const GENERATORS = {
  add: () => `${randInt(10, 999)} + ${randInt(10, 999)}`,

  sub: () => {
    const a = randInt(100, 1999);
    const b = randInt(10, a - 1);
    return `${a} − ${b}`;
  },

  mul: () => `${randInt(2, 30)} × ${randInt(2, 15)}`,

  div: () => {
    const divisor = randInt(2, 12);
    const quotient = randInt(2, 50);
    return `${divisor * quotient} ÷ ${divisor}`;
  },

  percent: () => `${pick([5, 10, 15, 20, 25, 50])}% de ${randInt(4, 40) * 10}`,

  decimal: () => `${formatHundredths(randInt(10, 990))} + ${formatHundredths(randInt(10, 990))}`,

  combined: () => `${randInt(2, 12)} × ${randInt(2, 12)} + ${randInt(1, 50)}`,
};

const GENERATOR_NAMES = Object.keys(GENERATORS);

export function generateExercises(count = EXERCISE_COUNT) {
  return Array.from({ length: count }, (_, index) => {
    const kind = pick(GENERATOR_NAMES);
    return `${index + 1}) ${GENERATORS[kind]()} =`;
  });
}
