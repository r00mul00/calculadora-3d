
export const MAX_DIGITS = 12;
export const MAX_MAGNITUDE = 1e99;
const SIGNIFICANT_DIGITS = 12;
const EXPONENT_THRESHOLD = 1e12;
const SMALL_THRESHOLD = 1e-6;

export const ERROR_TEXT = "Erro";

const KEY_ACTIONS = {
  key_0: { type: "digit", value: "0" },
  key_1: { type: "digit", value: "1" },
  key_2: { type: "digit", value: "2" },
  key_3: { type: "digit", value: "3" },
  key_4: { type: "digit", value: "4" },
  key_5: { type: "digit", value: "5" },
  key_6: { type: "digit", value: "6" },
  key_7: { type: "digit", value: "7" },
  key_8: { type: "digit", value: "8" },
  key_9: { type: "digit", value: "9" },
  key_dot: { type: "decimal" },
  key_sign: { type: "sign" },
  key_add: { type: "operator", value: "+" },
  key_sub: { type: "operator", value: "-" },
  key_mul: { type: "operator", value: "*" },
  key_div: { type: "operator", value: "/" },
  key_equal: { type: "equals" },
  key_percent: { type: "percent" },
  key_del: { type: "backspace" },
  key_clear: { type: "clear" },
};

export class DivisionByZeroError extends Error {}
export class OverflowError extends Error {}

export function roundResult(value) {
  if (!Number.isFinite(value)) throw new OverflowError("não finito");
  if (value === 0) return 0;
  const rounded = Number(value.toPrecision(SIGNIFICANT_DIGITS));
  if (Math.abs(rounded) >= MAX_MAGNITUDE) throw new OverflowError("magnitude excessiva");
  return rounded;
}

export function formatNumber(value) {
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude >= EXPONENT_THRESHOLD || magnitude < SMALL_THRESHOLD) {
    const [mantissa, exponent] = value.toExponential(SIGNIFICANT_DIGITS - 1).split("e");
    const trimmed = mantissa.includes(".") ? mantissa.replace(/\.?0+$/, "") : mantissa;
    return `${trimmed}E${Number(exponent)}`;
  }
  return String(Number(value.toPrecision(SIGNIFICANT_DIGITS)));
}

function countDigits(text) {
  return text.replace(/[^0-9]/g, "").length;
}

export class Calculator {
  constructor() {
    this.reset();
  }

  reset() {
    this.text = "0";
    this.value = 0;
    this.typing = false;
    this.replaceNext = false;
    this.accumulator = null;
    this.operator = null;
    this.lastOperator = null;
    this.lastOperand = null;
    this.error = false;
  }

  get state() {
    return {
      text: this.error ? ERROR_TEXT : this.text,
      operator: this.operator,
      error: this.error,
    };
  }

  press(keyId) {
    const action = KEY_ACTIONS[keyId];
    if (!action) return false;

    if (this.error && action.type !== "clear") return false;

    switch (action.type) {
      case "digit": this.inputDigit(action.value); break;
      case "decimal": this.inputDecimal(); break;
      case "sign": this.toggleSign(); break;
      case "operator": this.setOperator(action.value); break;
      case "equals": this.equals(); break;
      case "percent": this.percent(); break;
      case "backspace": this.backspace(); break;
      case "clear": this.reset(); break;
      default: return false;
    }
    return true;
  }

  inputDigit(digit) {
    if (this.replaceNext || !this.typing) {
      this.text = digit;
      this.replaceNext = false;
    } else {
      const negative = this.text.startsWith("-");
      const base = negative ? this.text.slice(1) : this.text;
      if (countDigits(base) >= MAX_DIGITS) return;
      const next = base === "0" ? digit : base + digit;
      this.text = (negative ? "-" : "") + next;
    }
    this.typing = true;
    this.syncValue();
  }

  inputDecimal() {
    if (this.replaceNext || !this.typing) {
      this.text = "0.";
      this.replaceNext = false;
      this.typing = true;
    } else if (!this.text.includes(".") && countDigits(this.text) < MAX_DIGITS) {
      this.text += ".";
    }
    this.syncValue();
  }

  toggleSign() {
    if (this.typing) {
      this.text = this.text.startsWith("-") ? this.text.slice(1) : `-${this.text}`;
      this.syncValue();
    } else if (this.value === 0) {
      this.text = "-0";
      this.typing = true;
      this.replaceNext = false;
      this.syncValue();
    } else {
      this.value = -this.value;
      this.text = formatNumber(this.value);
    }
  }

  backspace() {
    if (!this.typing) return;
    const negative = this.text.startsWith("-");
    const body = negative ? this.text.slice(1) : this.text;
    if (body.length <= 1) {
      this.text = "0";
      this.typing = false;
    } else {
      this.text = (negative ? "-" : "") + body.slice(0, -1);
    }
    this.syncValue();
  }

  setOperator(operator) {
    try {
      if (this.operator !== null && !this.replaceNext) {
        this.accumulator = this.compute(this.accumulator, this.operator, this.value);
        this.showValue(this.accumulator);
      } else if (this.accumulator === null) {
        this.accumulator = this.value;
      }
      this.operator = operator;
      this.lastOperator = null;
      this.replaceNext = true;
      this.typing = false;
    } catch (err) {
      this.fail();
    }
  }

  equals() {
    try {
      if (this.operator !== null) {
        const operand = this.replaceNext ? this.accumulator : this.value;
        const result = this.compute(this.accumulator, this.operator, operand);
        this.lastOperator = this.operator;
        this.lastOperand = operand;
        this.accumulator = null;
        this.operator = null;
        this.showValue(result);
      } else if (this.lastOperator !== null) {
        const result = this.compute(this.value, this.lastOperator, this.lastOperand);
        this.showValue(result);
      }
      this.replaceNext = true;
      this.typing = false;
    } catch (err) {
      this.fail();
    }
  }

  percent() {
    try {
      const base = this.value;
      let result;
      if (this.operator === "+" || this.operator === "-") {
        const operand = this.replaceNext ? this.accumulator : this.value;
        result = roundResult((this.accumulator * operand) / 100);
      } else {
        result = roundResult(base / 100);
      }
      this.showValue(result);
      this.typing = true;
      this.replaceNext = false;
      this.syncValue();
    } catch (err) {
      this.fail();
    }
  }

  compute(a, operator, b) {
    switch (operator) {
      case "+": return roundResult(a + b);
      case "-": return roundResult(a - b);
      case "*": return roundResult(a * b);
      case "/":
        if (b === 0) throw new DivisionByZeroError();
        return roundResult(a / b);
      default:
        throw new Error(`operador desconhecido: ${operator}`);
    }
  }

  showValue(value) {
    this.value = value;
    this.text = formatNumber(value);
    this.typing = false;
  }

  syncValue() {
    const parsed = Number(this.text);
    this.value = Number.isFinite(parsed) ? parsed : 0;
  }

  fail() {
    this.error = true;
    this.text = ERROR_TEXT;
    this.typing = false;
    this.operator = null;
    this.accumulator = null;
    this.lastOperator = null;
  }
}
