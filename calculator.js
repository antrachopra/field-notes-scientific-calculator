'use strict';

const expressionOutput = document.querySelector('#expression');
const resultOutput = document.querySelector('#result');
const answerPrefix = document.querySelector('#answer-prefix');
const errorOutput = document.querySelector('#error');
const angleIndicator = document.querySelector('#angle-indicator');
const angleButtonText = document.querySelector('#angle-button-text');
const angleToggle = document.querySelector('#angle-toggle');
const memoryIndicator = document.querySelector('#memory-indicator');
const historyList = document.querySelector('#history-list');

const functions = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'ln', 'log', 'sqrt', 'abs', 'exp']);
const state = { expression: '', result: 0, memory: null, degrees: true, evaluated: false, history: [] };
const MAX_EXPRESSION_LENGTH = 240;

function tokenize(source) {
  const text = source.replace(/[×·]/g, '*').replace(/[÷]/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi');
  const raw = [];
  let index = 0;
  while (index < text.length) {
    if (/\s/.test(text[index])) { index += 1; continue; }
    const remainder = text.slice(index);
    const number = remainder.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
    if (number) {
      const value = Number(number[0]);
      if (!Number.isFinite(value)) throw new Error('That number is outside the calculator range.');
      raw.push({ type: 'number', value: value });
      index += number[0].length;
      continue;
    }
    const name = remainder.match(/^[a-zA-Z]+/);
    if (name) { raw.push({ type: 'name', value: name[0].toLowerCase() }); index += name[0].length; continue; }
    const char = text[index];
    if ('+-*/%^!()'.includes(char)) {
      raw.push({ type: char === '(' || char === ')' ? 'paren' : char === '!' ? 'postfix' : 'operator', value: char });
      index += 1;
      continue;
    }
    throw new Error('I don’t recognize “' + char + '”.');
  }

  const endsValue = (token) => token && (token.type === 'number' || token.type === 'postfix' || (token.type === 'paren' && token.value === ')') || (token.type === 'name' && ['pi', 'e', 'ans'].includes(token.value)));
  const startsValue = (token) => token && (token.type === 'number' || (token.type === 'paren' && token.value === '(') || (token.type === 'name' && (functions.has(token.value) || ['pi', 'e', 'ans'].includes(token.value))));
  const tokens = [];
  raw.forEach((token, tokenIndex) => {
    if (tokenIndex > 0 && endsValue(raw[tokenIndex - 1]) && startsValue(token)) tokens.push({ type: 'operator', value: '*' });
    tokens.push(token);
  });
  return tokens;
}

function evaluate(source) {
  const tokens = tokenize(source);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = () => tokens[cursor++];
  const expect = (value) => {
    const token = take();
    if (!token || token.value !== value) throw new Error('Add a “' + value + '” to complete this expression.');
  };
  const toRadians = (value) => state.degrees ? value * Math.PI / 180 : value;
  const fromRadians = (value) => state.degrees ? value * 180 / Math.PI : value;

  function expression() {
    let value = term();
    while (peek()?.value === '+' || peek()?.value === '-') {
      const operator = take().value;
      const right = term();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  }
  function term() {
    let value = unary();
    while (['*', '/', '%'].includes(peek()?.value) || peek()?.value === 'mod') {
      const operator = take().value;
      const right = unary();
      if ((operator === '/' || operator === '%' || operator === 'mod') && right === 0) throw new Error('Division by zero is undefined.');
      if (operator === '*') value *= right;
      else if (operator === '/') value /= right;
      else value %= right;
    }
    return value;
  }
  function unary() {
    if (peek()?.value === '+') { take(); return unary(); }
    if (peek()?.value === '-') { take(); return -unary(); }
    return power();
  }
  function power() {
    const base = postfix();
    if (peek()?.value === '^') { take(); return Math.pow(base, unary()); }
    return base;
  }
  function postfix() {
    let value = primary();
    while (peek()?.value === '!') {
      take();
      if (!Number.isInteger(value) || value < 0 || value > 170) throw new Error('Factorial needs a whole number from 0 to 170.');
      let product = 1;
      for (let n = 2; n <= value; n += 1) product *= n;
      value = product;
    }
    return value;
  }
  function primary() {
    const token = take();
    if (!token) throw new Error('Enter a number or a scientific function.');
    if (token.type === 'number') return token.value;
    if (token.type === 'paren' && token.value === '(') {
      const value = expression();
      expect(')');
      return value;
    }
    if (token.type === 'name') {
      if (token.value === 'pi') return Math.PI;
      if (token.value === 'e') return Math.E;
      if (token.value === 'ans') return state.result;
      if (!functions.has(token.value)) throw new Error('“' + token.value + '” is not a supported function.');
      expect('(');
      const argument = expression();
      expect(')');
      switch (token.value) {
        case 'sin': return Math.sin(toRadians(argument));
        case 'cos': return Math.cos(toRadians(argument));
        case 'tan': return Math.tan(toRadians(argument));
        case 'asin': return fromRadians(Math.asin(argument));
        case 'acos': return fromRadians(Math.acos(argument));
        case 'atan': return fromRadians(Math.atan(argument));
        case 'ln': return Math.log(argument);
        case 'log': return Math.log10(argument);
        case 'sqrt': return Math.sqrt(argument);
        case 'abs': return Math.abs(argument);
        case 'exp': return Math.exp(argument);
        default: throw new Error('Function not available.');
      }
    }
    throw new Error('Check the expression and try again.');
  }

  if (!tokens.length) throw new Error('Enter a calculation first.');
  const value = expression();
  if (cursor !== tokens.length) {
    if (peek()?.value === ')') throw new Error('There are more closing parentheses than opening ones.');
    throw new Error('Check the expression near the end.');
  }
  if (!Number.isFinite(value)) throw new Error('The result is outside the calculator range.');
  return value;
}

function closeOpenParentheses(source) {
  let balance = 0;
  for (const character of source) {
    if (character === '(') balance += 1;
    if (character === ')') balance -= 1;
  }
  if (balance < 0) return source;
  return source + ')'.repeat(balance);
}

function formatNumber(value) {
  if (Object.is(value, -0) || Math.abs(value) < 1e-13) return '0';
  if (Number.isInteger(value) && Math.abs(value) < 1e12) return String(value);
  let text = value.toPrecision(12);
  if (!/[eE]/.test(text)) text = text.replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
  return text.replace('E', 'e');
}

function displayExpression(source) {
  return source.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/-/g, '−').replace(/pi/gi, 'π').replace(/\s+/g, ' ').trim();
}

function clearError() {
  errorOutput.hidden = true;
  errorOutput.textContent = '';
  resultOutput.classList.remove('has-error');
}

function renderHistory() {
  historyList.replaceChildren();
  if (!state.history.length) {
    const empty = document.createElement('p');
    empty.className = 'history-empty';
    empty.textContent = 'Your calculations will be noted here.';
    historyList.append(empty);
    return;
  }
  state.history.slice(0, 5).forEach((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-item';
    button.setAttribute('aria-label', 'Reuse ' + item.expression + ', result ' + item.result);
    const expression = document.createElement('span');
    expression.className = 'history-expression';
    expression.textContent = item.expression;
    const result = document.createElement('span');
    result.className = 'history-result';
    result.textContent = item.result;
    button.append(expression, result);
    button.addEventListener('click', () => {
      state.expression = item.result;
      state.result = Number(item.result);
      state.evaluated = true;
      updateDisplay();
    });
    historyList.append(button);
  });
}

function updateDisplay() {
  clearError();
  expressionOutput.textContent = state.expression ? displayExpression(state.expression) : 'Ready for calculation';
  if (state.evaluated) {
    resultOutput.textContent = formatNumber(state.result);
    answerPrefix.textContent = 'RESULT';
  } else if (state.expression.trim()) {
    try {
      resultOutput.textContent = formatNumber(evaluate(closeOpenParentheses(state.expression)));
      answerPrefix.textContent = 'PREVIEW';
    } catch {
      resultOutput.textContent = '—';
      answerPrefix.textContent = 'PREVIEW';
    }
  } else {
    resultOutput.textContent = '0';
    answerPrefix.textContent = 'PREVIEW';
  }
  angleIndicator.textContent = state.degrees ? 'DEG' : 'RAD';
  angleButtonText.textContent = state.degrees ? 'DEGREES' : 'RADIANS';
  angleToggle.setAttribute('aria-pressed', String(state.degrees));
  memoryIndicator.textContent = state.memory === null ? 'EMPTY' : formatNumber(state.memory);
  renderHistory();
}

function showError(message) {
  errorOutput.textContent = message;
  errorOutput.hidden = false;
  resultOutput.textContent = '—';
  resultOutput.classList.add('has-error');
  answerPrefix.textContent = 'CHECK';
}

function append(text, kind) {
  if (state.evaluated) {
    state.expression = kind === 'operator' ? formatNumber(state.result) : '';
    state.evaluated = false;
  }
  if (state.expression.length + text.length > MAX_EXPRESSION_LENGTH) {
    showError('This expression is getting long. Clear it to start a new one.');
    return;
  }
  state.expression += text;
  updateDisplay();
}

function appendDecimal() {
  if (state.evaluated) { state.expression = ''; state.evaluated = false; }
  const numberTail = state.expression.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/)?.[0];
  if (numberTail?.includes('.')) return;
  const tail = state.expression.trimEnd().slice(-1);
  if (!tail || '+-*/%^('.includes(tail)) state.expression += '0.';
  else if (tail === ')' || /[πa-zA-Z]/.test(tail)) state.expression += '×0.';
  else state.expression += '.';
  updateDisplay();
}

function backspace() {
  if (state.evaluated) { state.expression = formatNumber(state.result); state.evaluated = false; }
  const token = state.expression.match(/(?:asin|acos|atan|sin|cos|tan|sqrt|abs|exp|log|ln|pi)$/i)?.[0];
  state.expression = token ? state.expression.slice(0, -token.length) : state.expression.slice(0, -1);
  updateDisplay();
}

function toggleSign() {
  if (state.evaluated) {
    state.result *= -1;
    state.expression = formatNumber(state.result);
  } else if (!state.expression) {
    state.expression = '-';
  } else {
    const wrapped = state.expression.match(/^\(-\((.*)\)\)$/);
    state.expression = wrapped ? wrapped[1] : '(-(' + state.expression + '))';
  }
  updateDisplay();
}

function calculate() {
  if (!state.expression.trim()) return;
  try {
    const original = state.expression;
    const value = evaluate(closeOpenParentheses(original));
    const formatted = formatNumber(value);
    state.history.unshift({ expression: displayExpression(original), result: formatted });
    state.history = state.history.slice(0, 20);
    state.result = value;
    state.expression = formatted;
    state.evaluated = true;
    updateDisplay();
  } catch (error) {
    showError(error.message || 'That expression could not be calculated.');
  }
}

function safeCurrentValue() {
  if (!state.expression.trim()) return state.result;
  try { return evaluate(closeOpenParentheses(state.expression)); } catch { return null; }
}

function handleAction(action) {
  clearError();
  switch (action) {
    case 'clear': state.expression = ''; state.result = 0; state.evaluated = false; updateDisplay(); break;
    case 'delete': backspace(); break;
    case 'decimal': appendDecimal(); break;
    case 'equals': calculate(); break;
    case 'sign': toggleSign(); break;
    case 'square': append('^2', 'operator'); break;
    case 'power': append('^', 'operator'); break;
    case 'factorial': append('!', 'operator'); break;
    case 'reciprocal':
      state.expression = '1/(' + (state.evaluated ? formatNumber(state.result) : state.expression) + ')';
      state.evaluated = false;
      updateDisplay();
      break;
    case 'memory-clear': state.memory = null; updateDisplay(); break;
    case 'memory-recall': if (state.memory !== null) append(formatNumber(state.memory), 'value'); break;
    case 'memory-store': state.memory = state.evaluated ? state.result : safeCurrentValue(); updateDisplay(); break;
    case 'memory-add': {
      const value = state.evaluated ? state.result : safeCurrentValue();
      if (value !== null) state.memory = (state.memory || 0) + value;
      updateDisplay();
      break;
    }
    default: break;
  }
}

document.querySelector('.scientific-grid').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.function) append(button.dataset.function + '(', 'value');
  else if (button.dataset.insert !== undefined) append(button.dataset.insert, ['+', '−', '×', '÷', '%', ' mod ', '^'].includes(button.dataset.insert) ? 'operator' : 'value');
  else if (button.dataset.action) handleAction(button.dataset.action);
});

document.querySelector('.basic-grid').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.insert !== undefined) append(button.dataset.insert, ['+', '−', '×', '÷', '%'].includes(button.dataset.insert) ? 'operator' : 'value');
  else if (button.dataset.action) handleAction(button.dataset.action);
});

document.querySelector('.memory-row').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (button) handleAction(button.dataset.action);
});

angleToggle.addEventListener('click', () => { state.degrees = !state.degrees; updateDisplay(); });
document.querySelector('#clear-history').addEventListener('click', () => { state.history = []; updateDisplay(); });

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (/^[0-9]$/.test(event.key)) { append(event.key, 'value'); event.preventDefault(); return; }
  const operators = { '+': '+', '-': '−', '*': '×', '/': '÷', '%': '%', '^': '^', '(': '(', ')': ')', '!': '!' };
  if (operators[event.key]) { append(operators[event.key], ['+', '−', '×', '÷', '%', '^'].includes(operators[event.key]) ? 'operator' : 'value'); event.preventDefault(); return; }
  if (event.key === '.' || event.key === ',') { appendDecimal(); event.preventDefault(); return; }
  if (event.key === 'Enter' || event.key === '=') { calculate(); event.preventDefault(); return; }
  if (event.key === 'Backspace') { backspace(); event.preventDefault(); return; }
  if (event.key === 'Escape' || event.key === 'Delete') { handleAction('clear'); event.preventDefault(); return; }
  if (event.key.toLowerCase() === 'p') { append('π', 'value'); event.preventDefault(); }
});

updateDisplay();