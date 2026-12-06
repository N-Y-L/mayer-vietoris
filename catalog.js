"use strict";

const examples = (() => {
  function sphere(dimension) {
    // The boundary of a (dimension + 1)-simplex, split along one facet.
    const vertices = Array.from({length: dimension + 2}, (_, i) => i);
    const facets = vertices.map(v => vertices.filter(w => w !== v));
    return [[facets.pop()], facets];
  }

  // Glue the ends of a triangulated cylinder by the identity or a reflection.
  function cylinderGluing(reflect) {
    function vertex(x, y) {
      const column = reflect && y === 3 ? (3 - x) % 3 : x % 3;
      return 3 * (y % 3) + column;
    }
    const pieces = [[], []];
    for (let y = 0; y < 3; y++) {
      const band = pieces[y === 0 ? 0 : 1];
      for (let x = 0; x < 3; x++) {
        const a = vertex(x,y), b = vertex(x+1,y);
        const c = vertex(x+1,y+1), d = vertex(x,y+1);
        band.push([a,b,c], [a,c,d]);
      }
    }
    return pieces;
  }

  const projective = ["123","124","135","146","156","236","245","256","345","346"]
    .map(s => [...s].map(Number));
  const tetrahedronBoundary = sphere(2).flat();
  const catalog = {
    s1: {label: "Circle (S¹)", spaceTex: "S^1", spaceText: "S¹",
      pieces: [[[0,1],[1,2]], [[2,3],[0,3]]],
      coverNote: "Two arcs meet at their two endpoints."},
    s2: {label: "Sphere (S²)", spaceTex: "S^2", spaceText: "S²",
      pieces: sphere(2), coverNote: "Two disks meet along their boundary circle."},
    twoSpheres: {label: "Two disjoint spheres (S² ⊔ S²)", spaceTex: "S^2\\sqcup S^2", spaceText: "S² ⊔ S²",
      pieces: [tetrahedronBoundary, tetrahedronBoundary.map(face => face.map(v => v + 4))],
      coverNote: "U and V are the two sphere components. Their intersection is empty."},
    s3: {label: "3-sphere (S³)", spaceTex: "S^3", spaceText: "S³",
      pieces: sphere(3), coverNote: "Two 3-balls meet along their boundary 2-sphere."},
    disk: {label: "Disk (D²)", spaceTex: "D^2", spaceText: "D²",
      pieces: [[[0,1,2]], [[0,2,3]]],
      coverNote: "Two triangles share one edge."},
    torus: {label: "Torus (T²)", spaceTex: "T^2", spaceText: "T²",
      pieces: cylinderGluing(false),
      coverNote: "Two annuli meet along two circles. Both gluings preserve the circle coordinate."},
    klein: {label: "Klein bottle (K²)", spaceTex: "K^2", spaceText: "K²",
      pieces: cylinderGluing(true),
      coverNote: "Two annuli meet along two circles. One gluing reverses the circle coordinate."},
    rp2: {label: "Real projective plane (ℝP²)", spaceTex: "\\mathbb{R}P^2", spaceText: "ℝP²",
      pieces: [projective.slice(1), projective.slice(0,1)],
      coverNote: "A Möbius band and a disk meet along their boundary circle."}
  };

  // Remove one triangle from each triangulation and match their boundary cycles.
  function connectedSum(left, right) {
    const boundary = left[left.length - 1];
    const labels = new Map(right[0].map((vertex,i) => [vertex, boundary[i]]));
    let next = Math.max(...left.flat()) + 1;
    function relabel(vertex) {
      if (!labels.has(vertex)) labels.set(vertex, next++);
      return labels.get(vertex);
    }
    return [...left.slice(0,-1), ...right.slice(1).map(face => face.map(relabel))];
  }
  function addSums(base, first, last, orientable) {
    let surface = base;
    for (let genus = 2; genus <= last; genus++) {
      surface = connectedSum(surface, base);
      if (genus < first) continue;
      const symbol = orientable ? "Σ" : "N";
      const subscript = String(genus).replace(/\d/g, digit => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]);
      const kind = orientable ? "orientable" : "nonorientable";
      const display = symbol + subscript;
      catalog[kind + genus] = {
        label: (orientable ? "Orientable" : "Nonorientable") + " surface of genus " + genus + " (" + display + ")",
        spaceTex: (orientable ? "\\Sigma" : "N") + "_{" + genus + "}", spaceText: display,
        pieces: [surface.slice(0,1), surface.slice(1)],
        coverNote: "A disk and a genus-" + genus + " " + kind + " surface with one boundary circle meet along that circle."
      };
    }
  }
  addSums(catalog.torus.pieces.flat(), 2, 5, true);
  addSums(projective, 3, 10, false);

  // Count each face in the union once, even when both pieces contain it.
  for (const entry of Object.values(catalog)) {
    const faces = new Set();
    let chi = 0;
    function count(vertices) {
      const key = vertices.join(",");
      if (!vertices.length || faces.has(key)) return;
      faces.add(key);
      chi += vertices.length % 2 ? 1 : -1;
      vertices.forEach((_, i) => count(vertices.filter((_, j) => i !== j)));
    }
    for (const facet of entry.pieces.flat()) count([...facet].sort((a,b) => a-b));
    entry.chi = chi;
  }
  return catalog;
})();
if (typeof module !== "undefined" && module.exports) module.exports = examples;
