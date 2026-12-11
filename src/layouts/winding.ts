/**
 * The square spiral, and the same winding carried up one dimension at a time.
 *
 * In two dimensions it is the square spiral: cell 0 in the middle, then
 * outward anticlockwise.
 *
 * In more dimensions cell 0 is again in the middle, and round it come layers,
 * each the skin of a cube of that dimension. A layer is wound along its last
 * direction:
 *
 *   the floor: a whole block one dimension down, in that dimension's own
 *     winding, from its middle outward;
 *   the walls, slice by slice: each slice is the outermost layer of the
 *     winding one dimension down;
 *   the roof: a whole block again, wound from its edge inward.
 *
 * So the cube spiral has square spirals for floor and roof and rings for
 * walls, and the hypercube spiral has cube spirals for floor and roof and
 * cube skins for walls.
 *
 * Every layer is wound the same way round. That is what makes a straight row
 * through the layers follow one formula, of the same degree as the dimension,
 * the way a diagonal of the flat spiral follows one with k² in it. Alternating
 * the direction, or starting each slice where the last one ended, breaks it.
 *
 * Returns `dim` whole-number coordinates for each of the first `cells` cells.
 */
export function winding(dim: number, cells: number): Int16Array {
  const out = new Int16Array(cells * dim);

  if (dim === 2) {
    for (let c = 1, x = 0, y = 0, dx = 1, dy = 0, side = 1, walked = 0, turns = 0; c < cells; c++) {
      x += dx;
      y += dy;
      out[c * 2] = x;
      out[c * 2 + 1] = y;
      if (++walked === side) {
        walked = 0;
        const t = dx;
        dx = -dy;
        dy = t;
        if (++turns % 2 === 0) side++;
      }
    }
    return out;
  }

  const flat = dim - 1;
  let layers = 0;
  while ((2 * layers + 1) ** dim < cells) layers++;
  const below = winding(flat, (2 * layers + 1) ** flat);

  let c = 1;
  const put = (i: number, last: number) => {
    for (let a = 0; a < flat; a++) out[c * dim + a] = below[i * flat + a];
    out[c * dim + flat] = last;
    c++;
  };
  for (let k = 1; c < cells; k++) {
    const block = (2 * k + 1) ** flat;
    const inside = (2 * k - 1) ** flat;
    for (let i = 0; i < block && c < cells; i++) put(i, -k);
    for (let last = -k + 1; last < k; last++) {
      for (let i = inside; i < block && c < cells; i++) put(i, last);
    }
    for (let i = block - 1; i >= 0 && c < cells; i--) put(i, k);
  }
  return out;
}
