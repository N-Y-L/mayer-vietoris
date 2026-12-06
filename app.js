"use strict";

const byId = id => document.getElementById(id);
function sphere(dimension) {
  // The boundary of a (dimension + 1)-simplex, split along one facet.
  const vertices = Array.from({length: dimension + 2}, (_, i) => i);
  const facets = vertices.map(v => vertices.filter(w => v !== w));
  return [[facets.pop()], facets];
}
const examples = {
  s1: {pieces: [[[0,1],[1,2]], [[2,3],[0,3]]], spaceTex: "S^1", spaceText: "S¹"},
  s2: {pieces: sphere(2), spaceTex: "S^2", spaceText: "S²"},
  s3: {pieces: sphere(3), spaceTex: "S^3", spaceText: "S³"},
  disk: {pieces: [[[0,1,2]], [[0,2,3]]], spaceTex: "D^2", spaceText: "D²"}
};
let result = null;
let version = 0;
const options = () => ({...examples[byId("example").value], matrices: byId("matrices").checked});

function clearOutput(message = "") {
  version++;
  result = null;
  byId("paper").replaceChildren();
  byId("drawing").replaceChildren();
  byId("coverDetails").hidden = true;
  byId("latex").value = "";
  byId("status").className = "";
  byId("status").textContent = message;
  byId("image-status").textContent = byId("copy-status").textContent = "";
  for (const id of ["copy", "download", "png", "print"]) byId(id).disabled = true;
}

function drawCover({X, A, B}) {
  const drawing = byId("drawing");
  drawing.replaceChildren();
  function shape(tag, attrs) {
    const child = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attrs)) child.setAttribute(name, value);
    drawing.append(child);
    return child;
  }
  const points = new Map();
  const count = X.groups[0].length;
  X.groups[0].forEach(([v], i) => {
    const angle = Math.PI + i * 2 * Math.PI / count;
    points.set(v, count === 1 ? [200,105] : [200 + 140*Math.cos(angle),105 + 80*Math.sin(angle)]);
  });
  function color(s) {
    const u = A.index[s.length-1].has(s.join(","));
    const v = B.index[s.length-1].has(s.join(","));
    return u && v ? "#306b45" : u ? "#194e82" : "#96491f";
  }
  for (const s of X.groups[2] || []) {
    shape("polygon", {points:s.map(v=>points.get(v).join(",")).join(" "), fill:color(s), opacity:.15});
  }
  for (const edge of X.groups[1] || []) {
    const [[x1,y1],[x2,y2]] = edge.map(v=>points.get(v));
    shape("line", {x1,y1,x2,y2,stroke:color(edge),"stroke-width":2});
  }
  for (const [v,[cx,cy]] of points) {
    const circle = shape("circle", {cx,cy,r:4, fill:color([v])});
    const title = document.createElementNS(circle.namespaceURI,"title");
    title.textContent = "Vertex " + v; circle.append(title);
    if (count < 19) shape("text", {x:cx,y:cy+(cy>105?17:-9),"text-anchor":"middle","font-size":13}).textContent = v;
  }
  byId("caption").textContent = (X.groups[2]?.length ? "Projected 2-skeleton" : "Vertex and edge diagram");
  byId("coverDetails").hidden = false;
}

async function compile() {
  clearOutput("Computing…");
  const revision = version;
  try {
    const computed = compute(byId("u").value, byId("v").value);
    const opts = options();
    // Keep source available even if the browser's equation renderer fails.
    byId("latex").value = MVExport.fragment(computed, opts);
    result = computed;
    byId("copy").disabled = byId("download").disabled = false;
    drawCover(computed);
    await MathJax.startup.promise;
    if (revision !== version) return;
    const paper = document.createDocumentFragment();
    for (const block of MVExport.blocks(computed, opts)) {
      const el = document.createElement(block.kind === "math" ? "div" : "p");
      if (block.kind === "math") {
        el.className = "formula";
        const equation = MathJax.tex2svg(block.tex, {display:true});
        const error = equation.querySelector('[data-mml-node="merror"]');
        if (error) throw Error("Formula rendering failed. The LaTeX source is available below.");
        el.append(equation);
      } else {
        el.className = "output-note"; el.textContent = block.text;
      }
      paper.append(el);
    }
    byId("paper").replaceChildren(paper);
    byId("png").disabled = byId("print").disabled = false;
    byId("status").textContent = "";
  } catch (error) {
    if (revision !== version) return;
    byId("status").className = "error";
    byId("status").textContent = error.message;
  }
}
function loadExample() {
  const example = examples[byId("example").value];
  if (!example) { clearOutput("Edit either piece, then choose Compute."); return; }
  ["u","v"].forEach((id,i)=>byId(id).value = JSON.stringify(example.pieces[i]));
  compile();
}
byId("example").onchange = loadExample;
byId("compile").onclick = compile;
byId("matrices").onchange = () => { if (result) compile(); };
for (const id of ["u","v"]) byId(id).oninput = () => {
  byId("example").value = "custom";
  clearOutput("Choose Compute to update the result.");
};
byId("copy").onclick = async () => {
  const source = byId("latex");
  try { await navigator.clipboard.writeText(source.value); byId("copy-status").textContent = "Copied."; }
  catch {
    source.focus(); source.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch {}
    byId("copy-status").textContent = copied ? "Copied." : "Source selected. Use your copy shortcut.";
  }
};
byId("download").onclick = () => {
  const file = new Blob([MVExport.document(result, options())], {type:"text/plain;charset=utf-8"});
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file); link.download = "mayer-vietoris.tex";
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};
byId("png").onclick = async () => {
  const revision = version;
  byId("image-status").textContent = "Preparing PNG…";
  try { await downloadPNG(byId("paper")); if (revision === version) byId("image-status").textContent = ""; }
  catch (error) { if (revision === version) byId("image-status").textContent = error.message; }
};
byId("print").onclick = () => window.print();
loadExample();
