/**
 * Runtime polyfill for ES2024/ES2025 built-ins required by unpdf/pdfjs-dist on Node < 22.
 *
 * Production deployments and CI on Node 20 lack globalThis.Iterator, Iterator.prototype
 * helper methods (.map, .filter, .some, .find, .join, etc.), and Set.prototype.intersection,
 * which causes `PDF.js could not be resolved: ReferenceError: Iterator is not defined`.
 */

function defineHiddenMethod(target, key, fn) {
  if (!target || typeof target[key] === 'function') return;
  Object.defineProperty(target, key, {
    value: fn,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

function* wrapGenerator(iter) {
  yield* iter;
}

export function ensurePdfJsRuntimePolyfills() {
  const iterProto = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));

  if (typeof globalThis.Iterator === 'undefined') {
    function IteratorPolyfill() {
      if (new.target === IteratorPolyfill) {
        throw new TypeError('Abstract class Iterator not directly constructible');
      }
    }

    if (iterProto) {
      Object.defineProperty(iterProto, 'constructor', {
        value: IteratorPolyfill,
        writable: true,
        configurable: true,
        enumerable: false,
      });
      IteratorPolyfill.prototype = iterProto;
    }

    Object.defineProperty(globalThis, 'Iterator', {
      value: IteratorPolyfill,
      writable: true,
      configurable: true,
      enumerable: false,
    });
  } else if (iterProto && !globalThis.Iterator.prototype) {
    globalThis.Iterator.prototype = iterProto;
  }

  const targetProto = globalThis.Iterator.prototype || iterProto;
  if (targetProto) {
    defineHiddenMethod(targetProto, 'map', function map(mapper) {
      const source = this;
      return wrapGenerator((function* () {
        let index = 0;
        for (const value of source) {
          yield mapper(value, index++);
        }
      })());
    });

    defineHiddenMethod(targetProto, 'filter', function filter(predicate) {
      const source = this;
      return wrapGenerator((function* () {
        let index = 0;
        for (const value of source) {
          if (predicate(value, index++)) yield value;
        }
      })());
    });

    defineHiddenMethod(targetProto, 'flatMap', function flatMap(mapper) {
      const source = this;
      return wrapGenerator((function* () {
        let index = 0;
        for (const value of source) {
          const inner = mapper(value, index++);
          if (inner && typeof inner[Symbol.iterator] === 'function') {
            yield* inner;
          } else if (inner && typeof inner.next === 'function') {
            for (let step = inner.next(); !step.done; step = inner.next()) {
              yield step.value;
            }
          }
        }
      })());
    });

    defineHiddenMethod(targetProto, 'take', function take(limit) {
      const max = Math.max(0, Number(limit) || 0);
      const source = this;
      return wrapGenerator((function* () {
        let count = 0;
        for (const value of source) {
          if (count >= max) break;
          count++;
          yield value;
        }
      })());
    });

    defineHiddenMethod(targetProto, 'drop', function drop(limit) {
      const skip = Math.max(0, Number(limit) || 0);
      const source = this;
      return wrapGenerator((function* () {
        let count = 0;
        for (const value of source) {
          if (count++ < skip) continue;
          yield value;
        }
      })());
    });

    defineHiddenMethod(targetProto, 'toArray', function toArray() {
      return Array.from(this);
    });

    defineHiddenMethod(targetProto, 'forEach', function forEach(fn) {
      let index = 0;
      for (const value of this) {
        fn(value, index++);
      }
    });

    defineHiddenMethod(targetProto, 'some', function some(predicate) {
      let index = 0;
      for (const value of this) {
        if (predicate(value, index++)) return true;
      }
      return false;
    });

    defineHiddenMethod(targetProto, 'every', function every(predicate) {
      let index = 0;
      for (const value of this) {
        if (!predicate(value, index++)) return false;
      }
      return true;
    });

    defineHiddenMethod(targetProto, 'find', function find(predicate) {
      let index = 0;
      for (const value of this) {
        if (predicate(value, index++)) return value;
      }
      return undefined;
    });

    defineHiddenMethod(targetProto, 'reduce', function reduce(reducer, ...rest) {
      let index = 0;
      let hasAcc = rest.length > 0;
      let acc = rest[0];
      for (const value of this) {
        if (!hasAcc) {
          acc = value;
          hasAcc = true;
        } else {
          acc = reducer(acc, value, index);
        }
        index++;
      }
      if (!hasAcc) {
        throw new TypeError('Reduce of empty iterator with no initial value');
      }
      return acc;
    });

    defineHiddenMethod(targetProto, 'join', function join(separator = ',') {
      return Array.from(this).join(separator);
    });
  }

  defineHiddenMethod(Set.prototype, 'intersection', function intersection(other) {
    const result = new Set();
    if (!other) return result;
    const otherHas = typeof other.has === 'function' ? (v) => other.has(v) : null;
    if (otherHas) {
      for (const item of this) {
        if (otherHas(item)) result.add(item);
      }
    } else if (typeof other[Symbol.iterator] === 'function') {
      const otherSet = new Set(other);
      for (const item of this) {
        if (otherSet.has(item)) result.add(item);
      }
    }
    return result;
  });
}

ensurePdfJsRuntimePolyfills();

export default ensurePdfJsRuntimePolyfills;
