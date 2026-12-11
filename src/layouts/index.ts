import { box3, box4, box5 } from './box';
import { cone } from './cone';
import { cubeSpiral } from './cubeSpiral';
import { cube, fiveCube, hypercube } from './grid';
import { hexSpiral } from './hexSpiral';
import { hypercubeSpiral } from './hypercubeSpiral';
import { roundSpiral } from './roundSpiral';
import { rows } from './rows';
import { squareSpiral } from './squareSpiral';
import { torus } from './torus';
import { triangle } from './triangle';
import { tube } from './tube';
import { walk2, walk3, walk4 } from './walk';
import type { Dim, Layout } from './types';

export * from './types';
export { fit } from './fit';

/** Every arrangement, in the order the controls list them. To add one, write its file and add it here. */
export const layouts: Layout[] = [
  rows,
  squareSpiral,
  triangle,
  hexSpiral,
  roundSpiral,
  walk2,
  cube,
  cubeSpiral,
  cone,
  tube,
  box3,
  walk3,
  hypercube,
  hypercubeSpiral,
  torus,
  box4,
  walk4,
  fiveCube,
  box5,
];

export const DIMS: Dim[] = [2, 3, 4, 5];

export function layoutsIn(dim: Dim): Layout[] {
  return layouts.filter((l) => l.dim === dim);
}

export function layoutById(id: string): Layout | undefined {
  return layouts.find((l) => l.id === id);
}

/** Where an arrangement goes when the family rule below would pick the wrong relative. */
const RELATIVES: Record<string, Partial<Record<Dim, string>>> = {
  'square-spiral': { 3: 'cube-spiral', 4: 'hypercube-spiral' },
  'cube-spiral': { 2: 'square-spiral', 4: 'hypercube-spiral' },
  'hypercube-spiral': { 2: 'square-spiral', 3: 'cube-spiral' },
  tube: { 2: 'rows' },
  torus: { 2: 'rows', 3: 'tube' },
};

/** The arrangement to show when the viewer changes dimension: the closest relative of the current one. */
export function relativeIn(from: Layout, dim: Dim): Layout {
  const named = RELATIVES[from.id]?.[dim];
  const inDim = layoutsIn(dim);
  return (
    (named ? layoutById(named) : undefined) ??
    inDim.find((l) => l.family === from.family) ??
    inDim[0]
  );
}
