# Primes

The prime numbers as shapes you can turn, in two, three, four and five dimensions.

**See it: https://yxorama.github.io/primes/**

Every whole number is a dot and the primes are lit. The same numbers can be
arranged many ways: written in rows, wound into spirals, stacked into blocks,
rolled into a tube, closed into a ring through the fourth dimension. Switching
arrangement makes every dot fly to its new place, so you can watch one picture
turn into another.

One arrangement is a path instead of a shape: the prime walk steps from each
prime to the next and turns by an amount set by the gap between them. At most
angles it tangles; at a few it runs as a straight road, and a hair away from
those it curls into a ring.

## What is in it

| Dimensions | Arrangements |
|---|---|
| 2 | Rows, square spiral (Ulam), triangle (Klauber), hexagon spiral, round spiral (Sacks), prime walk |
| 3 | Block, cube spiral, cone, tube, sieve box, prime walk (climbing) |
| 4 | Hypercube, hypercube spiral, ring, sieve box, prime walk (two turns at once) |
| 5 | Five-cube, sieve box |

Four- and five-dimensional arrangements are shown as shadows: each is turned in
its own space, then projected down one dimension at a time until it is a 3D
scene, the way a tesseract is drawn as a cube inside a cube.

## Using it

- Drag to turn the scene (or to move around, in 2D). Scroll or pinch to zoom.
- Point at a dot to read its number and its prime factors.
- "Show lines" draws lines through the dots. The first kind picks out the rows richest in primes: every straight row of dots follows one formula, and some formulas give primes far more often than chance. The app counts the primes on every row, lights up the best ones and dims the rest; "Rows shown" sets how many. Point at a row to read its formula and its count. In the square spiral the richest row is Euler's n² + n + 41; the cube spiral and the hypercube spiral have rows of the same kind running through their layers, with n³ and n⁴ in their formulas.
- The other kinds of line run between primes that sit side by side, from each prime to the next, or through every number in turn, which draws the spiral or coil itself. "Show dots" hides the dots and leaves the lines.
- "Prime walk" draws the path from each prime to the next. "Turn for a gap of 2" sets the angle it turns by; the small "fine" slider beneath moves that angle by up to one degree either way, in steps as small as a ten-thousandth of a degree near its middle. At every multiple of 24° the walk is a straight road, the straightest at 120°; a touch off a road it curls into a ring; at other angles it tangles. At 120°, "Stretch sideways" shows the road leaning to one side: primes one below a multiple of 6 keep a small lead over primes one above. In 3D the walk climbs as it goes, so a ring becomes a spring. In 4D it has two turns at once, and two rings wind round a doughnut.
- In 4D, hold Shift and drag to turn through the fourth direction. In 5D, hold Option (Alt) and drag for the fifth.
- Double-click to return to the starting view.
- The address bar always holds a link to the current view.

## Running it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

`npm run build` writes a static site to `dist/`. It uses relative paths, so it
runs from any folder on any static host. Pushing to `main` publishes it to
GitHub Pages through `.github/workflows/deploy.yml`.

Add `?fps` to the address to show the frame rate.

## Adding an arrangement

An arrangement is one file in `src/layouts/` that fills in five coordinates for
every number, plus one line in `src/layouts/index.ts`. The scene, the morphing,
the lines and the hover readout need no changes. If its dots sit on a grid, it
can also say so (`lattice`), and the rows richest in primes are then found and
drawn for it. `tests/layouts.test.ts`, `tests/links.test.ts` and
`tests/rows.test.ts` check every registered arrangement automatically.

Built with [three.js](https://threejs.org), TypeScript and Vite.
