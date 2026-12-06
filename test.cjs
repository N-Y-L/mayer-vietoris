"use strict";
const assert = require("node:assert/strict");
const {test} = require("node:test");
const {compute} = require("./mv.js");

// Independent dense integer arithmetic for checking rank and compositions over Q.
// Scale the whole matrix by one common denominator to preserve its kernel.
function dense(columns, height) {
  const denoms = new Set(columns.flatMap(c => [...c.values()].map(v => v[1])));
  const scale = [...denoms].reduce((a, b) => a * b, 1n);
  return Array.from({length: height}, (_, i) => columns.map(column => {
    const [n, d] = column.get(i) || [0n, 1n];
    return n * (scale / d);
  }));
}

function matrixRank(matrix) {
  const m = matrix.map(row => [...row]);
  let rank = 0;
  for (let j = 0; rank < m.length && j < m[0].length; j++) {
    const i = m.findIndex((row, i) => i >= rank && row[j] !== 0n);
    if (i === -1) continue;
    [m[i], m[rank]] = [m[rank], m[i]];
    for (let k = rank + 1; k < m.length; k++) {
      if (m[k][j] === 0n) continue;
      const a = m[rank][j], b = m[k][j];
      m[k] = m[k].map((v, col) => a * v - b * m[rank][col]);
    }
    rank++;
  }
  return rank;
}

function check(a, b, betti) {
  const result = compute(JSON.stringify(a), JSON.stringify(b));
  if (betti) assert.deepEqual(result.rows.map(row => row.dims[0]), betti);
  let prev = [], prevRank = 0;
  result.rows.forEach(({maps, dims: [x, a, b, i]}, k) => {
    const dimensions = [x, a + b, i, result.rows[k + 1]?.dims[0] || 0];
    maps.forEach((columns, j) => {
      assert.equal(columns.length, dimensions[j]);
      for (const col of columns) for (const i of col.keys())
        assert.ok(Number.isInteger(i) && i >= 0 && i < dimensions[j + 1]);
      const matrix = dense(columns, dimensions[j + 1]);
      const rank = matrixRank(matrix);
      assert.equal(rank + prevRank, dimensions[j], "kernel/image dimensions");
      if (prev.length) {
        for (const row of matrix) for (let i = 0; i < prev[0].length; i++)
          assert.equal(row.reduce((acc, x, j) => acc + x * prev[j][i], 0n), 0n, "successive maps compose to zero");
      }
      prev = matrix;
      prevRank = rank;
    });
  });
  return result;
}

test("unreduced H⁰, empty/disjoint/equal pieces, duplicate facets", () => {
  check([], [], [0]);
  check([], [[-2], [7]], [2]);
  check([[0, 1]], [[2, 3]], [2, 0]);
  check([[0, 1], [1, 0], [1]], [[1, 0]], [1, 0]);
});

test("circle from two arcs: r is diagonal, s is the difference, δ(u,v)=v−u", () => {
  const {rows} = check([[0, 1], [1, 2], [2, 3]], [[3, 4], [4, 5], [0, 5]], [1, 1]);
  const [r, s, delta] = rows[0].maps;
  assert.deepEqual(dense(r, 2), [[1n], [1n]]);
  assert.deepEqual(dense(s, 2), [[1n, -1n], [1n, -1n]]);
  assert.deepEqual(dense(delta, 1), [[-1n, 1n]]);
});

test("S³ as two balls: the connecting map H²(S²) → H³(S³) is an isomorphism", () => {
  const vertices = [0, 1, 2, 3, 4];
  const facets = vertices.map(v => vertices.filter(w => w !== v));
  const {rows} = check(facets.slice(0, 1), facets.slice(1), [1, 0, 0, 1]);
  assert.deepEqual(rows[2].dims, [0, 0, 0, 1]);
  assert.equal(matrixRank(dense(rows[2].maps[2], 1)), 1);
});

test("real projective plane: restriction from the Möbius band to its boundary has degree two", () => {
  const triangles = ["123","124","135","146","156","236","245","256","345","346"].map(s => [...s].map(Number));
  const {rows} = check(triangles.slice(1), triangles.slice(0, 1), [1, 0, 0]);
  assert.deepEqual(dense(rows[1].maps[1], 1), [[2n]]);
});

test("torus with the periodic 3 × 3 triangulation", () => {
  const parts = [[], []];
  const v = (x, y) => x % 3 + 3 * (y % 3);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const a = v(i,j), b = v(i+1,j), c = v(i+1,j+1), d = v(i,j+1);
    parts[i % 2].push([a,b,c], [a,c,d]);
  }
  check(...parts, [1, 2, 1]);
});

test("100 reproducible simplicial covers are exact", () => {
  let seed = 42;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  for (let trial = 0; trial < 100; trial++) {
    const parts = [[], []];
    for (let i = 0; i < 10; i++) {
      const facet = [0,1,2,3,4,5,6].filter(() => random() < .44);
      if (facet.length) parts[Number(random() < .5)].push(facet);
    }
    check(...parts);
  }
});

test("malformed input and size limits produce errors", () => {
  for (const input of ["x","{}","[[]]","[[1,1]]","[[1.00000000000000001]]",
    "[[9007199254740992]]","[[0,1,2,3,4,5,6,7,8]]",
    JSON.stringify(Array.from({length:451}, (_, i) => [i]))])
    assert.throws(() => compute("[]", input));
});

const catalog = require("./catalog.js");

const surfaceBetti = {s2: [1,0,1], twoSpheres: [2,0,2], torus: [1,2,1], klein: [1,1,0], rp2: [1,0,0]};
for (let g = 2; g <= 5; g++) surfaceBetti["orientable" + g] = [1, 2*g, 1];
for (let k = 3; k <= 10; k++) surfaceBetti["nonorientable" + k] = [1, k-1, 0];

test("catalog Euler characteristics agree with face counts and known Betti numbers", () => {
  const betti = {...surfaceBetti, s1: [1,1], s3: [1,0,0,1], disk: [1,0,0]};
  assert.deepEqual(Object.keys(catalog).sort(), Object.keys(betti).sort());
  for (const [key, degrees] of Object.entries(betti)) {
    const example = catalog[key];
    assert.ok(example, key);
    const {X, rows} = check(...example.pieces, degrees);
    if (/^(non)?orientable/.test(key)) {
      // A disk and a once-punctured surface intersect in their boundary circle.
      assert.deepEqual(rows.map(row => row.dims.slice(1)),
        [[1,1,1], [0,2-example.chi,1], [0,0,0]], key);
    }
    const alternatingSum = counts => counts.reduce((sum, n, k) => sum + (k % 2 ? -n : n), 0);
    assert.equal(example.chi, alternatingSum(degrees), key);
    assert.equal(example.chi, alternatingSum(X.groups.map(faces => faces.length)), key);
  }
});

test("each closed surface preset has a single cycle as the link of every vertex", () => {
  for (const key of Object.keys(surfaceBetti)) {
    const facets = catalog[key].pieces.flat();
    const vertices = new Set(facets.flat());
    for (const v of vertices) {
      const link = new Map();
      for (const triangle of facets.filter(f => f.includes(v))) {
        assert.equal(triangle.length, 3);
        const [a,b] = triangle.filter(i => i !== v);
        for (const [x,y] of [[a,b],[b,a]]) {
          if (!link.has(x)) link.set(x, new Set());
          link.get(x).add(y);
        }
      }
      for (const neighbors of link.values()) assert.equal(neighbors.size, 2, key);
      const visited = new Set(), queue = [link.keys().next().value];
      while (queue.length) {
        const x = queue.pop();
        if (visited.has(x)) continue;
        visited.add(x);
        queue.push(...link.get(x));
      }
      assert.equal(visited.size, link.size, key);
    }
  }
});

test("the two annular covers at χ = 0 have different degree-one restriction maps", () => {
  for (const [key, rank] of [["torus", 1], ["klein", 2]]) {
    const {rows} = check(...catalog[key].pieces);
    assert.deepEqual(rows.map(row => row.dims.slice(1)), [[1,1,2], [1,1,2], [0,0,0]]);
    assert.equal(matrixRank(dense(rows[1].maps[1], 2)), rank);
  }
});

test("χ = 4 gives two sphere components and an empty overlap", () => {
  const {chi, pieces} = catalog.twoSpheres;
  assert.equal(chi, 4);
  const {I, rows} = check(...pieces, [2,0,2]);
  assert.equal(I.groups.flat().length, 0);
  assert.deepEqual(rows.map(row => row.dims), [[2,1,1,0], [0,0,0,0], [2,1,1,0]]);
});

const output = require("./export.js");

test("blank degree keeps the full sequence; a chosen degree gives just its group", () => {
  const preset = catalog.torus;
  const result = compute(...preset.pieces.map(piece => JSON.stringify(piece)));
  const full = output.fragment(result, preset);
  assert.equal(output.fragment(result, {...preset, degree: null}), full);
  assert.match(full, /\\begin\{cases\}/);

  for (const [degree, group] of [[0, "\\mathbb{R}"], [1, "\\mathbb{R}^{2}"], [2, "\\mathbb{R}"],
    [3, "0"], [Number.MAX_SAFE_INTEGER, "0"]]) {
    const options = {...preset, degree};
    const blocks = output.blocks(result, options);
    const summary = blocks.find(b => b.kind === "math" && b.tex.includes("\\mathrm{dR}"));
    assert.ok(summary, "missing de Rham result for degree " + degree);
    assert.equal(summary.tex.replace(/\s/g, ""), "H^{" + degree + "}_{\\mathrm{dR}}(T^2)\\cong" + group);
    assert.ok(output.fragment(result, options).includes(summary.tex));
    assert.ok(output.document(result, options).includes(summary.tex));
    assert.ok(!output.fragment(result, options).includes("\\begin{cases}"));
  }
});

test("degree selection keeps the incoming connecting map and its matrix", () => {
  const result = compute(...catalog.s3.pieces.map(piece => JSON.stringify(piece)));
  const segment = output.fragment(result, {degree: 3});
  assert.ok(segment.includes("\\delta^{2}"));
  assert.ok(segment.includes("r^{3}"));
  assert.ok(!segment.includes("r^{0}"));
  assert.ok(!segment.includes("\\begin{pmatrix}"));
  const matrices = output.fragment(result, {degree: 3, matrices: true});
  assert.match(matrices, /\\delta\^\{2\}\s*=\s*\\begin\{pmatrix\}\s*-?1\s*\\end\{pmatrix\}/);
  assert.ok(!matrices.includes("r^{0}="));
  const zero = output.fragment(result, {degree: 0});
  assert.ok(zero.includes("r^{0}"));
  assert.ok(!zero.includes("H^{-1}") && !zero.includes("r^{3}"));
});
