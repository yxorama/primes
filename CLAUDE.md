# Primes

An interactive web piece that shows the prime numbers as shapes in space, in 2D, 3D, 4D and 5D. In each dimension the same numbers can be arranged in several ways (rows, spirals, blocks, a tube, a ring, a walk from prime to prime and others). The viewer switches arrangement and dimension, and the dots fly from one shape to the next.

The owner is a designer and decides the look and the controls. The maths and the engine are ours to get right.

**State (2026-12-11):** first version built and checked in the browser. 19 arrangements, among them the prime walk in 2D, 3D and 4D, the rows richest in primes picked out as lines, three further kinds of line between dots, switches for dots and lines, hover readout for numbers and rows, morphing, phone layout, tests, a GitHub Pages workflow. Published the same day at the owner's request: public repository `yxorama/primes` on GitHub, site at https://yxorama.github.io/primes/. Every push to `main` republishes it, so push only when the owner asks.

**What the owner is after:** the patterns primes form, above all in more than two dimensions. They asked for the lines for that reason, after seeing two short films: one on the diagonals of the square spiral (each is one formula, Euler's n² + n + 41 the famous one), one on the "prime walk" (step forward, turn by an angle that depends on the prime, and the path runs in straight roads at some angles). New work should be judged by whether it makes such a pattern visible, not by whether it adds another shape.

**Public:** everything committed is public, so keep personal details out of files, and keep the site free of requests to other servers (no web fonts, no analytics, no CDN). Commits in this repository are made under the owner's GitHub no-reply address (set in the repository's own git settings), so their email stays out of the history.

## Commands

```bash
npm run dev      # dev server on http://localhost:5173 (also `.claude/launch.json`, name "primes")
npm test         # vitest: primes, every arrangement, the lines, the rows, the 4D/5D maths
npm run build    # type-check, then a static site in dist/ with relative paths
```

## Words used here

- **Dimension**: how many coordinates each dot has, 2 to 5. The screen always shows a 3D scene; 4D and 5D are shadows cast into it.
- **Arrangement** (`Layout` in code): a rule that gives every whole number a position. Example: "rows of 30", "square spiral".
- **Lines**: what "Show lines" draws. Four kinds, `Join` in `src/ui/panel.ts`. `rows` picks out the rows richest in primes (below). The other three (`links` in code) join pairs of numbers: `near` joins primes that sit side by side, `next` joins each prime to the next prime, `all` joins every number to the one after it.
- **Row**: a straight run of neighbouring dots along one direction of an arrangement's grid, cut wherever the formula behind it changes (the corners of a spiral). Along a row the numbers follow one formula: a fixed step in rows and blocks, one with n² in the flat spirals, n³ through the layers of the cube spiral, n⁴ through those of the hypercube spiral.
- **Chance**: how many primes a row would hold if primes fell at random with their usual thinning, the sum of 1 / ln n over its numbers. A row's richness is its primes divided by that.
- **Walk** (`Layout.path` in code): an arrangement that is a path trodden from prime to prime, not a shape. Its picture is the line from each prime to the next, so that line comes on with it.
- **Road, ring, tangle**: what the walk does at a given turn. A road is steady progress in one direction, a ring is a road bent round by a turn a touch off it, a tangle goes nowhere.
- **Family**: arrangements with the same character across dimensions. Changing dimension moves to the closest relative (`relativeIn` in `src/layouts/index.ts`).

## How it is built

- **Stack:** Vite, TypeScript, three.js (WebGL2), vitest. No UI framework; the controls are plain DOM in `src/ui/`.
- **Numbers:** buffer slot n always holds number n, for n from 0 to count − 1, in every arrangement. That is what lets any arrangement morph into any other, dot for dot. Where the classic drawing starts at 1 (square spiral, triangle, hexagon spiral), 0 shares 1's position.
- **Arrangements:** one file each in `src/layouts/`, registered in `src/layouts/index.ts`. A layout fills five coordinates per number (x, y, z, w, v; unused ones stay 0) and declares its sliders, caption and dot size. `fit()` then centres it and scales it into a ball of radius 1. Adding one must not touch the renderer; `tests/layouts.test.ts` checks every registered layout automatically.
- **Rows richest in primes:** three parts.
  - An arrangement whose dots sit on a grid says so with `Layout.lattice()` (optional; the round spiral, the cone and the sieve boxes have none, and the choice is hidden there). Either `cells`: whole-number coordinates per number plus the highest power a row's formula can have. Or `steps`, for the rolled-up sheets (tube, ring): rows are every number a fixed step apart and bend with the sheet.
  - `src/rows.ts` `findRows()` walks every direction of the grid (4 in 2D, 13, 40, 121 in 5D), cuts each line of dots where its formula changes (where the next difference stops being zero), counts primes against chance, and keeps the best 1,000 ranked by how far above chance they are, measured in chance's own spread (`score`). Ranking by plain ratio would favour short lucky rows. `formulaOf()` recovers a row's formula for the readout and writes it as simply as it can. Where the row only ever uses every other n it says so: the square spiral's diagonals read "n² + n + 41, n even" and "n² + 58, n odd", not 4k² + 2k + 41 and 4k² + 4k + 59. Rows that cannot be written that way keep a plain counter (3n² + 3n + 23 in the hexagon spiral).
  - `src/render/rowLines.ts` draws them: one screen-facing rectangle per piece of line, 3 CSS pixels wide (`ROW_WIDTH`), so unlike the hairlines they have real width. A straight row is one piece from end to end; a bent one a piece per dot. Rows are loaded best first, so "Rows shown" only changes how many pieces are drawn. The rows hold one set of positions and do not morph: like `near`, they fade out, are swapped, and return when the dots land. Each dot carries the rank of the best row it is on (`rank`), and the dot shader dims those on no shown row (`uRows`, `uRowDim`).
- **Lines between dots:** `src/links.ts` decides which numbers are joined and returns pairs of numbers; it knows nothing about drawing. `Cloud.lines` in `src/render/cloud.ts` is one `THREE.LineSegments` that reads the same two position buffers as the dots and takes the pairs as its index, so a line's ends ride exactly on their dots through morphs and 4D/5D turns, at no cost per frame. Three rules to keep:
  - `next` and `all` join the same numbers in every arrangement, so they morph along with the dots. `near` belongs to one arrangement: on a morph the old lines fade out, the pairs are swapped while nothing shows, and the new ones fade in as the dots land.
  - `Layout.reach` is how close two primes must be, in the layout's own units, to count as side by side: 1.5 takes in straight and diagonal neighbours on a square grid, 1.1 straight ones only. It is `null` for the sieve boxes, where many numbers share a cell; there `near` falls back to `next` and its choice is hidden. `tests/links.test.ts` checks `neighbours()` against a full search for every arrangement with a reach.
  - Brightness follows the total length of line (`ink()`), not the count, through `LINE_LOOK` in `src/main.ts`. Without that a tangle (prime-to-next in a block or a sieve box) adds up to solid white.
  - Finding `near` pairs takes about 40 ms for 100,000 numbers in 5D and 370 ms for a million, so while a slider is dragged there the lines step out and return when it rests (`relink('rest')`). The same holds for finding rows.
- **Prime walk:** `src/layouts/walk.ts`, one function for 2D, 3D and 4D.
  - The rule is the film's: start at 2, take one step to each next prime, and before each step turn by the angle for every 2 in the gap just crossed. That makes the step ending on prime q point along compass bearing turn × q / 2, clockwise from straight up, which is all the code computes. The numbers between two primes are spread evenly along the step that passes them; 0 and 1 share the start; the numbers past the last prime head for the first prime beyond the count.
  - Sliders hold whole numbers, so the angle is two of them: `turn` in whole degrees and `fine`, a position from −100 to 100 standing for position² / 10,000 degrees with the position's sign (`fineDegrees`). So −20 is −0.04° and 3 is 0.0009°, the film's 119.96° and 119.9991°. `ParamDef.under` draws the fine slider close beneath the main one with no readout of its own, and `ParamDef.show` lets the main slider's readout give the sum.
  - `ParamDef.sticky` keeps a setting when "How many numbers" changes. The walk's sliders have it; sliders like the width of the rows do not, and return to a value that suits the new count.
  - `Layout.path` does three things. The lines switch on when the walk is chosen and off again on leaving it, unless the viewer has touched the "Show lines" switch meanwhile (`linesLent` in `src/main.ts`). `reach` is `null`, so the line is the one from each prime to the next, which is the path. And numbers may share a place where the path crosses itself, so the test that every number has its own place is skipped.
  - 3D is the flat walk laid on the ground (x, z) with the height counting the steps taken, scaled so that the whole rise is `climb` / 10 times the walk's width on the ground. 4D adds a second turn that swings a second heading in the plane z–w; each plane gets √½ of every step, so a step is still 1 long.
  - On a walk the other numbers fade once there are more than 100,000 (`PATH_OTHERS` in `src/main.ts`, by the square of the ratio). Their faint dots pile up along the path; left alone, a million numbers on a tangle drew at 15 to 30 frames a second. Below about a hundredth of their usual brightness the dot shader stops drawing them at all, which is what a million numbers comes to: there the switch "Show the other numbers" changes nothing on a walk, though pointing at the path still reads them.
  - The caption says what the current turn does (`kindOf`, `verdict`): a road at every multiple of 24°, a ring a touch off one, a tangle elsewhere, with sentences of their own for 120°, 180° and 90°.
- **Dots while lines show:** big dots shrink (`DOT_WITH_LINES`, `uShrink`) so the lines between them can be seen; dots already a few pixels wide are left alone, since shrinking would only dim them. With the rows on show the dots keep their size: the rows are wide enough, and the primes on them read as beads on a string.
- **Hover:** a dot gives its number; if it is on a shown row, the row's formula and count follow. Pointing at a row away from its dots, or with the dots hidden, gives the row alone and lights it up (`uHot`).
- **Dot size:** `Layout.dot()` is the dot's width in the layout's own units. About 0.9 of the gap between neighbours for a sheet of numbers (rows, spirals, tube, ring). Far less for a solid block (0.36 in 3D, 0.2 in 4D, 0.15 in 5D), because dots pile up behind one another and additive blending washes out to white.
- **Rendering:** `src/render/cloud.ts` is one `THREE.Points` with a custom shader, one draw call, additive blending. Two position buffers and a blend value do the morph; small numbers set off first. The CPU never loops over the dots per frame, except for the hover pick.
- **4D and 5D:** `src/render/nd.ts`. A 5 × 5 rotation matrix built from seven plane angles (xw, yw, zw, xv, yv, zv, wv; the camera handles x, y, z). The vertex shader applies it, then casts the shadow 5D → 4D → 3D by perspective. `shadow()` in the same file repeats the sums on the CPU for the hover readout; the two must stay in step. Planes a dimension does not have ease back to zero. Dots are tinted warm when near along w and cool when far.
- **Box outline:** `src/render/frame.ts` always draws the 80 edges of a five-cube; sides of zero length fold it down to a tesseract, cube or square. Drawn opaque so folded-together edges look like one.
- **Links:** the address holds the view, `#tube?n=30000&width=120&lines=near&dots=off`, and `hashchange` applies it. `lines` is `rows`, `near`, `next` or `all` and is left out when lines are off; `rows=100` says how many rows are shown (left out at the usual 30); `dots=off` hides the dots. The walk's settings are `turn`, `fine`, `stretch` (2D), `climb` (3D) and `turn2`, `fine2` (4D), and `lines=off` says its line was switched off by hand. Handy for jumping straight to a view when checking work.
- **Deploy:** `.github/workflows/deploy.yml` tests, builds and publishes `dist/` to GitHub Pages on push to `main`. `vite.config.ts` sets `base: './'` so the site runs from `/<repository>/`. The repository's Pages source is set to "GitHub Actions".

## Catalogue of arrangements

**Bold** is built. The rest are ideas; add freely.

| Family | 2D | 3D | 4D | 5D |
|---|---|---|---|---|
| Rectangular | **Rows of width W**; **square spiral (Ulam)** | **Block filled row by row**; **cube spiral (the square spiral wound over cube shells)** | **Hypercube grid**; **hypercube spiral (the cube spiral wound over hypercube shells)** | **Five-cube grid**; the same winding once more |
| Angular | **Triangle of rows (Klauber)**; triangular spiral | Pyramid stacking; octahedron shells | 4D pyramid (5-cell) stacking; 16-cell shells | 5D simplex stacking |
| Hexagonal | **Hexagon-ring spiral**; six-spoke wheel | Stacked hex layers; close-packed spheres (12 neighbours) | 24-cell packing (24 neighbours) | D5 packing (40 neighbours) |
| Spiral | **Round spiral (Sacks, r = √n)**; polar (r = n, angle = n); sunflower (golden angle) | **Cone**; **tube (rows rolled up)**; ball-of-yarn spiral over sphere shells | **Ring (the tube closed through w, a flat torus)**; Hopf rings | Double rotation plus a rise |
| Sieve box | (n mod a, n mod b) | **7 × 5 × 3** | **7 × 5 × 3 × 2**, 210 cells | **7 × 5 × 3 × 2 × 11**, 2310 cells |
| Native primes | Gaussian primes (square symmetry); Eisenstein primes (hexagon symmetry) | Whole-number points with a² + b² + c² prime | Quaternion primes: a² + b² + c² + d² prime | Five squares summing to a prime |
| Gap cloud | (gap k, gap k+1) | Three gaps in a row | Four | Five |
| Walk | **Prime walk: a step to each next prime, turning by an angle for every gap of 2** | **The same walk, climbing with every step**; two angles on a sphere of headings | **Two turns at once, each in a plane of its own** | Two turns and a climb |

Notes on the families:

- **Cube spiral** winds every layer the same way round: across the bottom from its middle outward, up round the sides ring by ring, across the top from its edge inward, then to the middle of the next layer's bottom. Do not alternate the direction between layers or start each side ring where the last one ended: either breaks the single formula along a row through the layers. The price is a diagonal step where each side ring closes.
- **Hypercube spiral** is the same rule one dimension up, and both come from `winding()` in `src/layouts/winding.ts`, which works for any dimension: a layer's floor is a whole winding one dimension down, its walls are that winding's outermost layer repeated along the new direction, its roof the whole winding again, backwards. A 5D one would be one more line of code, but with 100,000 numbers it has only five layers, too few for a row through them to mean anything.
- **Walk** is the picture from the second film, and its 3D and 4D versions are our own. The heading of the step into prime p is turn × p / 2, so at a whole number of degrees it depends only on the remainder of p after dividing by m = 720 / (the largest number dividing both the turn and 720). What the walk does is in "Findings: the prime walk" below. A 5D walk is not built: changing to 5D from a walk lands on the five-cube.

- **Rectangular, angular, hexagonal, spiral, sieve box** all place the number line 0, 1, 2 …, so any of them can morph into any other.
- **Sieve box** gives number n the cell (n mod 7, n mod 5, n mod 3, n mod 2, n mod 11). Each side is one prime's sieve. Primes can only sit in cells where no coordinate is zero: 48 of the 210 cells in 4D, 480 of 2310 in 5D. Numbers sharing a cell form a small ball, earlier ones nearer its centre.
- **Native primes** would be different data: points of a lattice, not the number line. They cannot morph dot-for-dot with the others; cross-fade instead. In 4D every prime p gives a shell of 8(p + 1) points.
- **Gap cloud** would place the k-th prime by the sizes of the gaps that follow it.
- "Hexagonal" has no literal meaning above 3D. The stand-in is the densest packing of spheres in that dimension, which is what a honeycomb is in 2D.

## Findings: rows of primes

Counted with `findRows()` on a million numbers (2026-12-11). "Times chance" is primes on the row divided by what chance gives.

| Arrangement | Richest row | Primes on it | Times chance |
|---|---|---|---|
| Square spiral | n² + n + 41 (Euler's), found twice: even n on one half of the diagonal, odd n on the other. Then n² + 163 for even n | 272 of 481 | 6.7 |
| Triangle | n² + n + 41, the same formula as one whole column | 541 of 960 | 6.7 |
| Hexagon spiral | 3n² + 3n − 199 | 203 of 376 | 7.0 |
| Rows, tube, ring (990 wide) | 990n + 241 | 353 of 1,010 | 4.4 |
| Block (side 100) | 9,900n + 973 | 39 of 91 | 5.6 |
| Cube spiral | n³ + 11n − 1 for even n, a row through the layers | 30 of 47 | 6.9 |
| Hypercube | 1,260n + 1,067 | 16 of 23 | 8.9 |
| Hypercube spiral | n⁴ + n³ + 59n² + 86n + 46 for odd n, a row through the layers | 10 of 11 | 11 |
| Five-cube | 110,484n + 22,549 | 8 of 9 | 11 |

- The square spiral's secret carries into three and four dimensions: wound the right way, rows through the layers are single formulas with n³ or n⁴, and the best are as rich as Euler's line. We have not looked for earlier work on this; search before calling it new in anything public.
- The neatest find in 4D: with 100,000 numbers, the row n⁴ + 58 for odd n holds 139, 683, 2,459, 6,619, 14,699, 28,619, 50,683, 83,579, and all eight are prime. The flat spiral has its twin, n² + 58 for odd n, at 6.1 times chance.
- Rows through the layers get shorter as the dimension rises: a million numbers make 50 layers in the cube spiral but only 16 in the hypercube spiral. So the 4D figures rest on 8 to 14 numbers each, and of the 1,000 best rows there, about two thirds run through the layers; the rest lie inside one layer and are the cube spiral's and the flat spiral's own rows.
- Rows in the blocks are short (at most one side long), so their high ratios rest on few numbers. That is why rows are ranked by score, not ratio.
- In rows, tube and ring the best a column can do is fixed by the width: 30 / 8 for a width that is a multiple of 30, 210 / 48 for 210. Nothing there beats about 4.5.

## Findings: the prime walk

Counted on the primes below 100,000 (9,592 steps) and below a million (78,498 steps), 2026-12-11. Lengths are in steps.

- **Roads at every multiple of 24°, and nowhere else among whole degrees.** Add up the headings of every remainder a prime can leave: the sum is zero, and the walk a tangle, unless m has no repeated prime factor, which among whole degrees means 24, 48, 72, 96, 120, 144, 168. The sum always points straight up or down the picture, so every road is vertical. The walk covers one step of road for every 2 steps at 120° (m = 6), every 4 at 72° and 144° (m = 10 and 5), every 8 at 24°, 48°, 96° and 168° (m = 30 and 15). `tests/layouts.test.ts` checks all 181 whole degrees.
- **The road at 120° is very straight.** Below 100,000 it is 4,795 long and 42 wide; below a million 39,248 long and 118 wide. After 3 there are two headings only, up and to the right for primes one above a multiple of 6, up and to the left for those one below.
- **It leans left and never comes back.** The primes one below a multiple of 6 lead those one above by 22 at 100,000 and 34 at a million (at most 136 on the way), and are never behind in that range. This is the bias Chebyshev noticed in 1853. "Stretch sideways" makes it visible; no centre line is drawn yet.
- **A touch off a road, a ring.** Off by d degrees, the heading swings round once every 720 / d numbers: every 18,000 at 119.96° (five and a half loops in 100,000 numbers), every 800,000 at 119.9991° (the film's slow uncurling arc). The ring's radius is the road's speed divided by the swing, so it shrinks as primes thin out, like 1 / ln n: the loops spiral inward. At 119.96° the whole figure is about 360 across with 100,000 numbers.
- **180° is a tug of war on one line**: primes one above a multiple of 4 step right, those one below step left. The left leads by 25 at 100,000 and 147 at a million, and is first behind at 26,861.
- **90° keeps to a square grid** (four headings, by the remainder after dividing by 8), 30° and 45° wander freely. All stay small: about 50 across at 100,000 and 100 to 170 at a million, against roads thousands long.
- **3D:** the climb turns a ring into a spring that narrows toward the top, a road into a slanted line, the tug of war at 180° into a zigzag record of who led when, and a tangle into a knotted thread.
- **4D:** two turns each a touch off a road make two rings at once, and the path winds round a doughnut (a flat torus, as in the Ring arrangement). With 45° and 135° every step runs along one of the four directions of a hypercube grid, by the prime's remainder after dividing by 16. With both turns the same the walk is the flat one, tilted.
- The roads and rings in the plane are in the film. We have not looked for earlier work on the 3D and 4D versions; search before calling them new in anything public.

## Measured

On the owner's Mac, in the app's browser pane at 1280 × 800 (2026-12-11): 144 frames a second with 100,000 dots (the display's limit), 71 with 1,000,000. With a million numbers and lines on: 84 with the line through every number, 101 with side-by-side lines. Sieve in Node: 10M numbers in 12 ms, 100M in 360 ms. Not yet measured on a phone.

Finding the rows, in Node: 5 to 15 ms for 100,000 numbers in 2D and 3D, 30 to 40 ms in 4D, 46 ms in 5D. For a million: 60 to 110 ms in 2D, 160 to 230 ms in 3D, 480 to 600 ms in 4D, 590 ms in 5D.

Frames a second with a million numbers and the rows on show (same Mac and pane): 144 in the hypercube spiral with 30 rows and in the cube spiral with 1,000 rows; 84 in the square spiral with 30 rows; 53 in the tube with all 242 of its rows, which bend and so take a piece of line per dot (about 244,000 pieces, the most the row drawing holds).

The walk with a million numbers and its line on (same Mac and pane): 144 frames a second for the ring, for a tangle at 30°, for the 3D tangle at 90° and for the 4D walk. At 300,000 numbers, where the other numbers have not yet faded far, a tangle draws at 60 to 80. Dragging the walk's sliders with a million numbers costs about 26 ms a step.

Past about a million dots the picture turns to fog whatever the hardware does. The five-cube is already close to fog at 100,000.

## Checking work

- A change to an arrangement, the shaders or the controls is not done until it has been seen moving in the browser pane. Run the tests as well; they do not replace looking.
- The browser pane must be showing (`show_pane` "preview") or the page gets about one frame a second and morphs appear stuck. If `tabs_context` still says the pane is hidden (the owner is not looking at it), do not wait for morphs: load each view fresh, with a changing query before the hash (`/?a=3#cube-spiral?n=30000&lines=rows`), which places the dots at once. The frame counter is not to be trusted then.
- The pane is narrower than 720 px, so by default it shows the phone layout. Set the viewport to 1280 × 800 to see the desktop one, and set it back afterwards.
- Jump to a view by address (`location.hash = '#box-4?n=100000&lines=next'`), then wait about 3 seconds for the morph before a screenshot.
- Lines are one device pixel wide and can vanish in a scaled-down screenshot. Use fewer numbers (1,000 to 10,000) or zoom in when checking them.
- The frame rate shows in the top right in dev, and with `?fps` on the built site.
- Console must be clean.

## Open decisions for the owner

- The look. What is there now is a placeholder: Prussian-blue ground, lamp-coloured dots, one old-style system serif, every control drawn as a lit or unlit dot. It is in `src/style.css` and the `PALETTE` in `src/main.ts`.
- Whether non-primes should be faint (now) or hidden by default.
- The lines: which of the four kinds stay, their wording, and which is picked first (now: the rows richest in primes, 30 of them). The three kinds between dots are hairlines because browsers draw nothing thicker; the rows are drawn another way and can be any width (now 3 pixels).
- The rows: how wide and bright, how far the other dots step back (now to about half), and whether the readout's wording ("6.7 times what chance gives") is the right way to say it.
- The prime walk: what it opens on (now the film's ring at 119.96°; in 4D two rings, 119.96° with 119.7975°), the wording of its sliders ("Turn for a gap of 2", "fine", "Stretch sideways", "Climb", "Second turn"), and whether the lean at 120° needs a centre line drawn to be read.
- Who it is for (own exploration, portfolio piece, public site). This decides how much the piece explains itself.
- A licence for the public repository. There is none yet: the code can be read by anyone but nobody is licensed to reuse it.
- Which arrangements to build next. Still missing from the first request: more angular and hexagonal ones above 2D.

## Known gaps

- Lines in the sieve boxes are a tangle, and in 4D and 5D they pile up into a white sliver whenever the turning shows the primes edge-on (every prime but 2 sits in the odd half). The dots do the same there.
- With a million numbers in 4D or 5D, finding the rows holds the picture still for about half a second when the arrangement changes.
- With lines on, the column of controls is a little taller than an 800-pixel-high window; the hint at its foot scrolls out of sight. On a phone the four kinds of line and the "Rows shown" slider need a scroll to reach.

- The walk in 4D has five sliders, so its column of controls is about 140 pixels taller than an 800-pixel-high window and needs a scroll; on a phone all the walk's sliders do.
- The walk has no rows richest in primes and no side-by-side lines (it has no grid), so those two choices are hidden there.
- No slice control yet for 4D and 5D (show one thin layer of the hidden direction). It is the main aid still missing for reading dense clouds.
- On touch screens there is no way to turn by hand through the fourth and fifth directions; only the automatic turn.
- Not yet run on a real phone or in Safari or Firefox.
