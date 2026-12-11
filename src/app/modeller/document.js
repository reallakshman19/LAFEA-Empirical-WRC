/** Immutable local-stress feature document and incremental evaluator. No DOM or kernel dependencies. */
const canonicalDocuments=new WeakSet();
function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(canonical);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  throw new TypeError('Model parameters must be finite JSON data');
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function orderFeatures(features) {
  if (!Array.isArray(features)) throw new TypeError('Features must be an array');
  const nodes = new Map(), pending = new Map(), users = new Map();
  for (const f of features) {
    if (!f || typeof f.id !== 'string' || !f.id.trim() || typeof f.op !== 'string' || !f.op.trim() || !Array.isArray(f.inputs) || !f.inputs.every(i => typeof i === 'string') || !f.params || Array.isArray(f.params) || typeof f.params !== 'object') throw new TypeError('Invalid feature');
    if (nodes.has(f.id)) throw new Error(`Duplicate feature ${f.id}`);
    nodes.set(f.id, f);
    pending.set(f.id, f.inputs.length);
    users.set(f.id, []);
  }
  for (const f of features) {
    for (const id of f.inputs) {
      if (!nodes.has(id)) throw new Error(`Missing dependency ${id} of ${f.id}`);
      users.get(id).push(f.id);
    }
  }
  const queue = features.filter(f => pending.get(f.id) === 0).map(f => f.id);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const id of users.get(queue[cursor])) {
      pending.set(id, pending.get(id) - 1);
      if (pending.get(id) === 0) queue.push(id);
    }
  }
  if (queue.length !== features.length) throw new Error('Circular feature dependency');
  return queue.map(id => nodes.get(id));
}

export function createDocument(features, revision) {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new TypeError('Invalid revision');
  const data = canonical(features);
  orderFeatures(data);
  const document=freeze({ schema: 'local-stress/1', revision, features: data });
  canonicalDocuments.add(document);return document;
}

export function transact(document, changes) {
  if (!Array.isArray(changes)) throw new TypeError('Changes must be an array');
  const next = new Map(document.features.map(f => [f.id, f]));
  for (const change of changes) {
    if (change.type === 'put') next.set(change.feature.id, change.feature);
    else if (change.type === 'remove') {
      if (!next.delete(change.id)) throw new Error(`Unknown feature ${change.id}`);
    } else throw new Error(`Unknown change ${change.type}`);
  }
  return createDocument([...next.values()], document.revision + 1);
}

export function restoreDocument(text) {
  const parsed = JSON.parse(text);
  if (parsed.schema !== 'local-stress/1') throw new Error('Unsupported document schema');
  return createDocument(parsed.features, parsed.revision);
}

export function createHistory(initial, limit) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new TypeError('History limit must be positive');
  let present = initial;
  const past = [], future = [];
  return Object.freeze({
    current: () => present,
    apply(changes) {
      const next = transact(present, changes);
      if (JSON.stringify(next.features) === JSON.stringify(present.features)) return present;
      past.push(present.features);
      if (past.length > limit) past.shift();
      future.length = 0;
      present = next;
      return present;
    },
    undo() {
      if (!past.length) return present;
      future.push(present.features);
      present = createDocument(past.pop(), present.revision + 1);
      return present;
    },
    redo() {
      if (!future.length) return present;
      past.push(present.features);
      present = createDocument(future.pop(), present.revision + 1);
      return present;
    }
  });
}

export function createEvaluator(operations) {
  const registry = new Map(Object.entries(operations));
  let cache = new Map(), version = 0;
  return Object.freeze({
    evaluate(document) {
      const order = orderFeatures(document.features);
      const current = new Map(), diagnostics = new Map();
      let computed = 0, reused = 0;
      for (const f of order) {
        const deps = f.inputs.map(id => current.get(id));
        if (deps.some(d => !d)) {
          diagnostics.set(f.id, 'Dependency unavailable');
          continue;
        }
        const signature = JSON.stringify([f.op, canonicalDocuments.has(document)?f.params:canonical(f.params), f.inputs, deps.map(d => d.version)]);
        const previous = cache.get(f.id);
        if (previous?.signature === signature) {
          current.set(f.id, previous);
          reused++;
          continue;
        }
        try {
          const operation = registry.get(f.op);
          if (!operation) throw new Error(`Unsupported operation ${f.op}`);
          const value = freeze(canonical(operation(f.params, deps.map(d => d.value))));
          current.set(f.id, { signature, version: ++version, value });
          computed++;
        } catch (error) {
          diagnostics.set(f.id, String(error.message ?? error));
        }
      }
      cache = current;
      return Object.freeze({ revision: document.revision, values: new Map([...current].map(([id, entry]) => [id, entry.value])), diagnostics, computed, reused });
    },
    clear() { cache.clear(); }
  });
}
