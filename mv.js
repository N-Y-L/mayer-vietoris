"use strict";

// Sparse column vectors over Q, with canonical [numerator, denominator] entries.
const ONE = [1n, 1n];
const NEG_ONE = [-1n, 1n];
const ZERO = [0n, 1n];
const unit = i => new Map([[i, ONE]]);
const key = simplex => simplex.join(",");

function rational(n, d) {
  if (d === 0n) throw new Error("Zero denominator");
  if (n === 0n) return ZERO;
  if (d < 0n) [n, d] = [-n, -d];
  let a = n < 0n ? -n : n, b = d;
  while (b !== 0n) [a, b] = [b, a % b];
  return [n / a, d / a];
}

function addMultiple(target, vector, [n, d]) {
  for (const [i, [u, v]] of vector) {
    const [a, b] = target.get(i) || ZERO;
    const sum = rational(a * v * d + b * u * n, b * v * d);
    if (sum[0] === 0n) target.delete(i);
    else target.set(i, sum);
  }
}

function scaled(vector, factor) {
  const copy = new Map();
  addMultiple(copy, vector, factor);
  return copy;
}

// Each pivot carries coordinates transformed by the same elimination steps.
class Echelon {
  pivots = new Map();

  reduce(vector, coordinates = new Map()) {
    const v = new Map(vector), c = new Map(coordinates);
    while (v.size) {
      const i = Math.min(...v.keys());
      const row = this.pivots.get(i);
      if (!row) break;
      const [n, d] = v.get(i);
      addMultiple(v, row.vector, [-n, d]);
      addMultiple(c, row.coordinates, [-n, d]);
    }
    return [v, c];
  }

  // Return a dependence relation, or null when we added an independent column.
  insert(vector, coordinates = new Map()) {
    const [v, c] = this.reduce(vector, coordinates);
    if (!v.size) return c;
    const i = Math.min(...v.keys()), [n, d] = v.get(i);
    this.pivots.set(i, {vector: scaled(v, [d, n]), coordinates: scaled(c, [d, n])});
    return null;
  }
}

function simplicesIn(text) {
  let facets;
  try {
    facets = JSON.parse(text);
  } catch {
    throw new Error("Enter a JSON list such as [[0,1],[1,2]].");
  }
  if (!Array.isArray(facets)) throw new Error("Expected a list of simplices.");
  // JSON.parse rounds decimal literals before Number.isSafeInteger can inspect them.
  if (!/^[\s\d,\[\]-]*$/u.test(text)) throw new Error("Use integer vertex labels written in decimal digits.");
  const faces = new Map();
  function include(vertices) {
    const id = key(vertices);
    if (faces.has(id)) return;
    faces.set(id, vertices);
    if (faces.size > 450) throw new Error("Use at most 450 nonempty faces per piece, counting all dimensions.");
    if (vertices.length > 1) {
      for (let i = 0; i < vertices.length; i++) include(vertices.filter((_, j) => j !== i));
    }
  }
  for (const facet of facets) {
    if (!Array.isArray(facet) || !facet.length || !facet.every(Number.isSafeInteger))
      throw new Error("Each simplex must be a list of one or more safe integers.");
    if (facet.length !== new Set(facet).size) throw new Error("A simplex contains a repeated vertex.");
    if (facet.length > 8) throw new Error("Use at most eight vertices per simplex.");
    include([...facet].sort((a, b) => a - b));
  }
  return faces;
}

function simplexOrder(left, right) {
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

function cohomology(incoming, outgoing) {
  const imageAndCycles = new Echelon(), dependencies = new Echelon(), basis = [];
  for (const boundary of incoming) imageAndCycles.insert(boundary);
  outgoing.forEach((column, i) => {
    const cycle = dependencies.insert(column, unit(i));
    if (cycle !== null && imageAndCycles.insert(cycle, unit(basis.length)) === null)
      basis.push(cycle);
  });
  function coords(cycle) {
    // Coboundaries carry zero coordinates. Independent cycles carry unit vectors.
    const [remainder, negativeCoordinates] = imageAndCycles.reduce(cycle);
    if (remainder.size) throw new Error("Internal error: expected a cocycle.");
    return scaled(negativeCoordinates, NEG_ONE);
  }
  return {basis, coords};
}

function cochainComplex(faces, top) {
  const groups = Array.from({length: top + 2}, () => []);
  for (const simplex of faces.values()) groups[simplex.length - 1].push(simplex);
  for (const simplices of groups) simplices.sort(simplexOrder);
  const index = groups.map(simplices => new Map(simplices.map((s, i) => [key(s), i])));
  const d = groups.map(simplices => simplices.map(() => new Map()));
  for (let k = 1; k <= top; k++) {
    groups[k].forEach((simplex, row) => {
      simplex.forEach((_, i) => {
        const face = simplex.filter((_, j) => i !== j);
        const col = index[k - 1].get(key(face));
        d[k - 1][col].set(row, i % 2 ? NEG_ONE : ONE);
      });
    });
  }
  const H = Array.from({length: top + 1}, (_, k) => cohomology(d[k - 1] || [], d[k]));
  return {groups, index, d, H};
}

// Restriction to a subcomplex or extension by zero to a larger complex.
function transfer(vector, source, target, k) {
  const image = new Map();
  for (const [i, coefficient] of vector) {
    const j = target.index[k].get(key(source.groups[k][i]));
    if (j !== undefined) image.set(j, coefficient);
  }
  return image;
}

function compute(aText, bText) {
  const a = simplicesIn(aText), b = simplicesIn(bText);
  const union = new Map([...a, ...b]);
  const intersection = new Map([...a].filter(([id]) => b.has(id)));
  const top = Math.max(0, ...[...union.values()].map(s => s.length - 1));
  const [X, A, B, I] = [union, a, b, intersection].map(faces => cochainComplex(faces, top));
  const rows = [];

  for (let k = 0; k <= top; k++) {
    const [hx, ha, hb, hi] = [X, A, B, I].map(space => space.H[k]);
    const dims = [hx, ha, hb, hi].map(h => h.basis.length);
    const restriction = hx.basis.map(cycle => {
      const image = ha.coords(transfer(cycle, X, A, k));
      for (const [i, value] of hb.coords(transfer(cycle, X, B, k)))
        image.set(ha.basis.length + i, value);
      return image;
    });
    const difference = [
      ...ha.basis.map(z => hi.coords(transfer(z, A, I, k))),
      ...hb.basis.map(z => scaled(hi.coords(transfer(z, B, I, k)), NEG_ONE))
    ];
    const connecting = hi.basis.map(cycle => {
      if (k === top) return new Map();
      // Lift z to (a,0) with a|I=z. Then da|I=0, so (da,0) glues to X.
      const lift = transfer(cycle, I, A, k), coboundary = new Map();
      for (const [i, coefficient] of lift) addMultiple(coboundary, A.d[k][i], coefficient);
      return X.H[k + 1].coords(transfer(coboundary, A, X, k + 1));
    });
    rows.push({dims, maps: [restriction, difference, connecting]});
  }
  return {X, A, B, I, rows, top};
}

if (typeof module !== "undefined" && module.exports) module.exports = {compute};
