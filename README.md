# Mayer–Vietoris calculator

[Open the calculator](https://n-y-l.github.io/mayer-vietoris/) or open `index.html` locally. No build or install.

Pick a listed Euler characteristic or leave it on **All**, choose a shape, and review its two pieces before computing. For a custom space, enter two lists of maximal simplices. Shared vertex labels define the intersection. Enter a degree to show its group and adjacent maps, or leave it blank for all degrees. Copy the typeset sequence’s LaTeX, download a PNG or .tex file, or print to PDF.

The calculator uses exact rational cochains to compute all real cohomology groups and maps, including the connecting maps. For a triangulated smooth manifold this gives its de Rham cohomology. Each piece supports up to 450 nonempty simplices and dimension 7.

Test with `node --test test.cjs`. MIT. This is made with OpenAI Codex. The bundled [MathJax 3.2.2](https://github.com/mathjax/MathJax/tree/3.2.2) renderer is [Apache-2.0](vendor/MathJax-LICENSE).
