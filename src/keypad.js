
export const KIND = Object.freeze({
  DIGIT: "digit",
  FUNCTION: "fn",
  OPERATOR: "op",
});

export const KEYS = Object.freeze({
  key_clear:   { label: "ON/C", kind: KIND.FUNCTION },
  key_del:     { label: "DEL",  kind: KIND.FUNCTION },
  key_percent: { label: "%",    kind: KIND.FUNCTION },
  key_div:     { label: "÷",    kind: KIND.OPERATOR },
  key_7:       { label: "7",    kind: KIND.DIGIT },
  key_8:       { label: "8",    kind: KIND.DIGIT },
  key_9:       { label: "9",    kind: KIND.DIGIT },
  key_mul:     { label: "×",    kind: KIND.OPERATOR },
  key_4:       { label: "4",    kind: KIND.DIGIT },
  key_5:       { label: "5",    kind: KIND.DIGIT },
  key_6:       { label: "6",    kind: KIND.DIGIT },
  key_sub:     { label: "−",    kind: KIND.OPERATOR },
  key_1:       { label: "1",    kind: KIND.DIGIT },
  key_2:       { label: "2",    kind: KIND.DIGIT },
  key_3:       { label: "3",    kind: KIND.DIGIT },
  key_add:     { label: "+",    kind: KIND.OPERATOR },
  key_0:       { label: "0",    kind: KIND.DIGIT },
  key_dot:     { label: ".",    kind: KIND.DIGIT },
  key_sign:    { label: "±",    kind: KIND.FUNCTION },
  key_equal:   { label: "=",    kind: KIND.OPERATOR },
});

export const KEY_COLORS = Object.freeze({
  [KIND.DIGIT]:    { background: "#ece9e2", text: "#2a2d33" },
  [KIND.FUNCTION]: { background: "#bfc6cf", text: "#1f2328" },
  [KIND.OPERATOR]: { background: "#f29a3d", text: "#ffffff" },
});

export const KEYBOARD_MAP = Object.freeze({
  "0": "key_0", "1": "key_1", "2": "key_2", "3": "key_3", "4": "key_4",
  "5": "key_5", "6": "key_6", "7": "key_7", "8": "key_8", "9": "key_9",
  ".": "key_dot", ",": "key_dot",
  "+": "key_add", "-": "key_sub", "*": "key_mul", "/": "key_div",
  "%": "key_percent", "=": "key_equal", "Enter": "key_equal",
  "Backspace": "key_del", "Escape": "key_clear", "Delete": "key_clear",
});
