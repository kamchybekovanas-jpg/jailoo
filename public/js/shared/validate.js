// One validation engine shared by the browser and the server (§8 ENQ-02).
// Implements the JSON Schema subset used by Jailoo's schemas: type (with coercion of
// form strings), enum, const, required, minLength, maxLength, pattern, format=email,
// minimum, maximum, multipleOf-free integers, if/then, and the custom keyword
// `maxField` (value must not exceed another field's value).
const EMAIL_RE = /^[^\s@"<>()[\]\\,;:]+@[^\s@"<>()[\]\\,;:]+\.[a-z]{2,}$/i;

function coerce(value, type) {
  if (value === undefined || value === null) return value;
  if (type === 'integer' || type === 'number') {
    if (typeof value === 'string') {
      const t = value.trim();
      if (t === '') return undefined;
      if (!/^-?\d+(\.\d+)?$/.test(t)) return value;
      return Number(t);
    }
    return value;
  }
  if (type === 'boolean') {
    if (value === 'on' || value === 'true' || value === '1' || value === 1) return true;
    if (value === 'false' || value === '0' || value === '' || value === 0) return false;
    return value;
  }
  if (type === 'string' && typeof value === 'string') {
    const t = value.trim();
    return t === '' ? undefined : t;
  }
  return value;
}

function typeOk(value, type) {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'integer':
      return Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'object':
      return value !== null && typeof value === 'object' && !Array.isArray(value);
    default:
      return true;
  }
}

function matchesIf(cond, data) {
  if (!cond || !cond.properties) return false;
  return Object.entries(cond.properties).every(([k, rule]) => {
    const v = data[k];
    if (rule.enum) return rule.enum.includes(v);
    if ('const' in rule) return v === rule.const;
    return true;
  });
}

export function validate(schema, input, { coerceTypes = true } = {}) {
  const errors = [];
  const value = {};
  const src = input && typeof input === 'object' ? input : {};
  const props = schema.properties || {};

  for (const [key, rule] of Object.entries(props)) {
    let v = src[key];
    if (coerceTypes) v = coerce(v, rule.type);
    if (v === undefined || v === null) continue;
    const push = (keyword, params = {}) => errors.push({ field: key, keyword, params });
    if (rule.type && !typeOk(v, rule.type)) {
      push('type', { type: rule.type });
      continue;
    }
    if (rule.enum && !rule.enum.includes(v)) {
      push('enum', { allowed: rule.enum });
      continue;
    }
    if ('const' in rule && v !== rule.const) {
      push('const', { const: rule.const });
      continue;
    }
    if (typeof v === 'string') {
      const len = [...v].length;
      if (rule.minLength !== undefined && len < rule.minLength) push('minLength', { limit: rule.minLength });
      else if (rule.maxLength !== undefined && len > rule.maxLength) push('maxLength', { limit: rule.maxLength });
      else if (rule.format === 'email' && !EMAIL_RE.test(v)) push('format', { format: 'email' });
      else if (rule.pattern && !new RegExp(rule.pattern, 'u').test(v)) push('pattern', { format: rule.patternName || 'pattern' });
    }
    if (typeof v === 'number') {
      if (rule.minimum !== undefined && v < rule.minimum) push('minimum', { limit: rule.minimum });
      else if (rule.maximum !== undefined && v > rule.maximum) push('maximum', { limit: rule.maximum });
    }
    value[key] = v;
  }

  const required = [...(schema.required || [])];
  for (const clause of schema.allOf || []) {
    if (clause.if && matchesIf(clause.if, value) && clause.then?.required) required.push(...clause.then.required);
  }
  for (const key of required) {
    if (value[key] === undefined && !errors.some((e) => e.field === key)) {
      errors.push({ field: key, keyword: 'required', params: {} });
    }
  }

  for (const [key, rule] of Object.entries(props)) {
    if (rule.maxField && value[key] !== undefined && value[rule.maxField] !== undefined && value[key] > value[rule.maxField]) {
      errors.push({ field: key, keyword: 'maxField', params: { other: rule.maxField } });
    }
  }

  if (schema.additionalProperties === false) {
    for (const key of Object.keys(src)) {
      if (!(key in props)) errors.push({ field: key, keyword: 'additionalProperties', params: {} });
    }
  }

  // Report errors in form (schema) order so the first error is the first field on screen.
  const order = Object.keys(props);
  errors.sort((a, b) => (order.indexOf(a.field) + 1 || 999) - (order.indexOf(b.field) + 1 || 999));
  return { valid: errors.length === 0, errors, value };
}
