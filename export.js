// The preview and both LaTeX exports consume the same sequence of blocks.
const MVExport = (() => {
  const R = "\\mathbb{R}";
  const spaces = [["X", "X"], ["U", "A"], ["V", "B"], ["W", "I"]];
  const arrows = ["r", "s", "\\delta"];
  const math = tex => ({kind: "math", tex});
  const text = (plain, tex = plain) => ({kind: "text", text: plain, tex});
  const space = n => n === 0 ? "0" : n === 1 ? R : R + "^{" + n + "}";
  const arrow = (i, k) => "\\xrightarrow{" + arrows[i] + "^{" + k + "}}";
  const term = (value, label) => "\\underbrace{" + value + "}_{" + label + "}";

  function terms([x, u, v, w], k) {
    const h = "H^{" + k + "}";
    return [
      term(space(x), h + "(X)"),
      term(space(u) + "\\oplus " + space(v), h + "(U)\\oplus " + h + "(V)"),
      term(space(w), h + "(W)")
    ];
  }

  function degreeRow(dims, k, begin, end) {
    const [first, middle, last] = terms(dims, k);
    return [begin, first, arrow(0, k), middle, arrow(1, k), last, end].join(" ").trim();
  }

  function sequence(rows, degree) {
    const start = "0\\longrightarrow", finish = "\\longrightarrow 0";
    if (degree == null) {
      return rows.map(({dims}, k) => degreeRow(dims, k, k === 0 ? start : "",
        k === rows.length - 1 ? finish : arrow(2, k) + "{}"));
    }
    if (degree > rows.length) {
      return [start + " " + term("0", "H^{" + degree + "}(X)") + " " + finish];
    }
    const lines = [];
    if (degree > 0) {
      const k = degree - 1;
      const [, middle, last] = terms(rows[k].dims, k);
      lines.push(["\\cdots\\longrightarrow", middle, arrow(1, k), last, arrow(2, k) + "{}"].join(" "));
    }
    const dims = rows[degree]?.dims || [0, 0, 0, 0];
    lines.push(degreeRow(dims, degree, degree === 0 ? start : "",
      degree >= rows.length - 1 ? finish : "\\longrightarrow\\cdots"));
    return lines;
  }

  function summary(rows, spaceTex, degree) {
    const exponent = degree == null ? "p" : String(degree);
    const lhs = spaceTex ? "H^{" + exponent + "}_{\\mathrm{dR}}(" + spaceTex + ")" :
      (degree == null ? "H^p" : "H^{" + exponent + "}") + "(X;" + R + ")";
    if (degree != null) return lhs + "\\cong " + space(rows[degree]?.dims[0] || 0);
    const degrees = new Map();
    rows.forEach(({dims: [n]}, k) => {
      if (!n) return;
      if (!degrees.has(n)) degrees.set(n, []);
      degrees.get(n).push(k);
    });
    if (!degrees.size) return lhs + "=0\\quad\\text{for all }p";
    const cases = [...degrees].map(([n, ks]) => {
      const condition = ks.length === 1 ? "p=" + ks[0] : "p\\in\\{" + ks.join(",") + "\\}";
      return space(n) + " & " + condition;
    });
    cases.push("0 & \\text{otherwise}");
    return lhs + "\\cong\\begin{cases}\n" + cases.join(" \\\\\n") + "\n\\end{cases}";
  }

  function number([num, den]) {
    if (den === 1n) return String(num);
    return (num < 0n ? "-" : "") + "\\tfrac{" + (num < 0n ? -num : num) + "}{" + den + "}";
  }

  function matrixBlocks(columns, height, name) {
    const width = columns.length;
    if (!columns.some(column => column.size)) {
      return [math(name + "=0_{" + height + "\\times " + width + "}")];
    }
    if (height <= 8 && width <= 8) {
      const rows = Array.from({length: height}, (_, i) => columns.map(column =>
        column.has(i) ? number(column.get(i)) : "0"
      ).join(" & "));
      return [math(name + "=\\begin{pmatrix}\n" + rows.join(" \\\\\n") + "\n\\end{pmatrix}")];
    }
    // Large maps are specified by their nonzero entries, using one-based indices.
    const result = [math(name + "\\in " + R + "^{" + height + "\\times " + width + "}")];
    const entries = [];
    columns.forEach((col, j) => {
      for (const [i, c] of col) entries.push("(" + name + ")_{" + (i+1) + "," + (j+1) + "}=" + number(c));
    });
    for (let i = 0; i < entries.length; i += 3) result.push(math(entries.slice(i, i+3).join(",\\quad ")));
    return result;
  }

  // Use indices into the lexicographic list of k-simplices to keep long
  // or negative user-supplied vertex labels out of typeset cocycle sums.
  function basisBlocks(space, k, symbol) {
    return space.H[k].basis.flatMap((z, j) => {
      const terms = [...z].sort(([i], [l]) => i-l).map(([i, c], t) => {
        const [n, d] = c;
        const abs = n < 0n ? -n : n;
        const sign = n < 0n ? "-" : t ? "+" : "";
        return sign + (abs === d ? "" : number([abs, d])) + "\\epsilon_{" + (i+1) + "}";
      });
      const lines = [];
      for (let t = 0; t < terms.length; t += 6) lines.push(terms.slice(t, t+6).join(" "));
      const label = "z^{" + k + "}_{" + symbol + "," + (j+1) + "}";
      return lines.map((line, n) => math((n ? "\\phantom{" + label + "=}" : label + "=") + line));
    });
  }

  function blocks(result, {matrices = false, spaceTex, spaceText, degree} = {}) {
    if (degree != null && (!Number.isSafeInteger(degree) || degree < 0))
      throw new RangeError("Use a nonnegative integer for the degree.");
    const rows = sequence(result.rows, degree);
    // spaceTex and spaceText come only from known manifold presets.
    const named = spaceTex && spaceText;
    const cover = named
      ? text("X = U ∪ V triangulates " + spaceText + ", with W = U ∩ V. Cohomology uses real coefficients.",
             "\\(X=U\\cup V\\) triangulates \\(" + spaceTex + "\\), with \\(W=U\\cap V\\). Cohomology uses real coefficients.")
      : text("X = U ∪ V, W = U ∩ V. Cohomology uses real coefficients.",
             "\\(X=U\\cup V,\\; W=U\\cap V\\). Cohomology uses real coefficients.");
    const output = [
      cover,
      math("\\begin{gathered}\n" + rows.join(" \\\\\n") + "\n\\end{gathered}"),
      math(summary(result.rows, named ? spaceTex : null, degree))
    ];
    if (!named) output.push(text("If X triangulates a smooth manifold M, these are also the de Rham groups of M.",
                                 "If \\(X\\) triangulates a smooth manifold \\(M\\), then \\(H^p_{\\mathrm{dR}}(M)\\cong H^p(X;\\mathbb{R})\\)."));
    if (!matrices || degree > result.rows.length) return output;
    output.push(text("The restriction pair r uses U before V. The map s subtracts the V restriction from the U restriction. Matrices act on columns. For large matrices only nonzero entries are listed."));
    output.push(text("The basis consists of the classes of the cocycles z below. Within each piece and degree, εᵢ is dual to the i-th simplex in lexicographic order, starting at 1. Each simplex is oriented by increasing vertex label.",
                     "The basis consists of the classes of the cocycles \\(z\\) below. Within each piece and degree, \\(\\epsilon_i\\) is dual to the \\(i\\)-th simplex in lexicographic order, starting at 1. Each simplex is oriented by increasing vertex label."));
    result.rows.forEach((row, k) => {
      const incoming = degree != null && k === degree - 1;
      if (degree != null && k !== degree && !incoming) return;
      const [, u, v, w] = row.dims;
      const heights = [u + v, w, result.rows[k+1]?.dims[0] || 0];
      for (const [symbol, prop] of spaces) {
        if (!incoming || symbol !== "X") output.push(...basisBlocks(result[prop], k, symbol));
      }
      row.maps.forEach((columns, i) => {
        const shown = degree == null ? i !== 2 || k+1 < result.rows.length :
          incoming ? i !== 0 : i !== 2;
        if (shown) {
          output.push(...matrixBlocks(columns, heights[i], arrows[i] + "^{" + k + "}"));
        }
      });
    });
    if (degree === result.rows.length) {
      // The final nonempty cochain degree can still map into this zero group.
      for (const name of arrows.slice(0, 2)) output.push(...matrixBlocks([], 0, name + "^{" + degree + "}"));
    }
    return output;
  }

  function fragment(result, options) {
    return "% Preamble: \\usepackage{amsmath,amssymb}\n" + body(result, options);
  }

  function body(result, options) {
    return blocks(result, options).map(b => b.kind === "math" ? "\\[\n" + b.tex + "\n\\]" : b.tex).join("\n\n");
  }

  function documentSource(result, options) {
    return "\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n\\begin{document}\n\n" +
      body(result, options) + "\n\n\\end{document}\n";
  }

  return {blocks, fragment, document: documentSource};
})();

if (typeof module !== "undefined" && module.exports) module.exports = MVExport;
