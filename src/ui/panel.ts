import { DIMS, layoutsIn, type Dim, type Layout, type ParamDef, type Params } from '../layouts';
import { formatNumber } from './describe';

/**
 * What the lines show: the rows richest in primes, or lines that join primes
 * sitting side by side, each prime to the next prime, or every number to the
 * one after it.
 */
export type Join = 'rows' | 'near' | 'next' | 'all';

/** The stops of the "Rows shown" slider. */
export const ROW_STOPS = [1, 3, 10, 30, 100, 300, 1000] as const;

export interface PanelState {
  layout: Layout;
  count: number;
  counts: readonly number[];
  params: Params;
  paramDefs: ParamDef[];
  dots: boolean;
  others: boolean;
  lines: boolean;
  join: Join;
  /** How many of the richest rows to pick out, and how many there are to pick from. */
  rows: number;
  rowsFound: number;
  drift: boolean;
}

export interface PanelEvents {
  dim(dim: Dim): void;
  layout(id: string): void;
  count(count: number): void;
  param(key: string, value: number): void;
  dots(on: boolean): void;
  others(on: boolean): void;
  lines(on: boolean): void;
  join(kind: Join): void;
  rows(shown: number): void;
  drift(on: boolean): void;
}

const TOUCH = window.matchMedia('(pointer: coarse)').matches;

const HINTS: Record<Dim, string> = TOUCH
  ? {
      2: 'Drag to move around and pinch to zoom in. Tap a dot to read its number.',
      3: 'Drag to turn it and pinch to zoom in. Tap a dot to read its number.',
      4: 'Drag to turn it and pinch to zoom in. Tap a dot to read its number.',
      5: 'Drag to turn it and pinch to zoom in. Tap a dot to read its number.',
    }
  : {
      2: 'Drag to move around and scroll to zoom in. Point at a dot to read its number.',
      3: 'Drag to turn it and scroll to zoom in. Point at a dot to read its number.',
      4: 'Drag to turn it. Hold Shift and drag to turn it through the fourth direction.',
      5: 'Drag to turn it. Hold Shift and drag for the fourth direction, Option and drag for the fifth.',
    };

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A radio button dressed as plain text. Real radios, so arrow keys and screen readers work unaided. */
function choice(group: string, value: string, text: string, onPick: () => void): HTMLLabelElement {
  const label = el('label', 'choice');
  const input = el('input');
  input.type = 'radio';
  input.name = group;
  input.value = value;
  input.addEventListener('change', () => input.checked && onPick());
  label.append(input, el('span', undefined, text));
  return label;
}

function slider(name: string): {
  root: HTMLLabelElement;
  input: HTMLInputElement;
  value: HTMLOutputElement;
  title: HTMLSpanElement;
} {
  const root = el('label', 'slider');
  const title = el('span', 'slider-name', name);
  const value = el('output');
  const input = el('input');
  input.type = 'range';
  root.append(title, value, input);
  return { root, input, value, title };
}

/** A slider's value as it reads beside it. */
function read(def: ParamDef, params: Params): string {
  return def.show ? def.show(params[def.key], params) : formatNumber(params[def.key]);
}

function toggle(text: string, onChange: (on: boolean) => void): {
  root: HTMLLabelElement;
  input: HTMLInputElement;
} {
  const root = el('label', 'toggle');
  const input = el('input');
  input.type = 'checkbox';
  input.addEventListener('change', () => onChange(input.checked));
  root.append(input, el('span', undefined, text));
  return { root, input };
}

export class Panel {
  private readonly dims = el('div', 'dims');
  private readonly list = el('div', 'arrangements');
  private readonly caption = el('p', 'caption');
  private readonly sliders = el('div', 'sliders');
  private readonly paramSliders = el('div', 'param-sliders');
  private readonly hint = el('p', 'hint');
  private readonly countSlider = slider('How many numbers');
  private readonly dots: ReturnType<typeof toggle>;
  private readonly others: ReturnType<typeof toggle>;
  private readonly lines: ReturnType<typeof toggle>;
  private readonly joins = el('div', 'joins');
  private readonly rowSlider = slider('Rows shown');
  private readonly drift: ReturnType<typeof toggle>;
  private listKey = '';
  private paramKey = '';

  constructor(
    root: HTMLElement,
    private readonly events: PanelEvents,
  ) {
    const header = el('header');
    header.append(
      el('h1', undefined, 'Primes'),
      el('p', 'legend', 'Every dot is a whole number. The bright ones are prime.'),
    );

    this.dims.setAttribute('role', 'radiogroup');
    this.dims.setAttribute('aria-label', 'Dimensions');
    for (const dim of DIMS) {
      this.dims.append(choice('dim', String(dim), String(dim), () => events.dim(dim)));
    }
    this.dims.append(el('span', 'dims-word', 'dimensions'));

    this.list.setAttribute('role', 'radiogroup');
    this.list.setAttribute('aria-label', 'Arrangement');
    this.caption.setAttribute('aria-live', 'polite');

    this.countSlider.input.addEventListener('input', () => {
      const count = this.counts[Number(this.countSlider.input.value)];
      this.countSlider.value.textContent = formatNumber(count);
      events.count(count);
    });
    this.sliders.append(this.countSlider.root, this.paramSliders);

    this.dots = toggle('Show dots', events.dots);
    this.others = toggle('Show the other numbers', events.others);
    this.others.root.classList.add('sub');
    this.lines = toggle('Show lines', events.lines);
    this.joins.setAttribute('role', 'radiogroup');
    this.joins.setAttribute('aria-label', 'What the lines join');
    this.joins.append(
      choice('join', 'rows', 'along the rows richest in primes', () => events.join('rows')),
      choice('join', 'near', 'between primes side by side', () => events.join('near')),
      choice('join', 'next', 'from each prime to the next', () => events.join('next')),
      choice('join', 'all', 'through every number in turn', () => events.join('all')),
    );
    this.rowSlider.root.classList.add('sub');
    this.rowSlider.input.min = '0';
    this.rowSlider.input.max = String(ROW_STOPS.length - 1);
    this.rowSlider.input.step = '1';
    this.rowSlider.input.addEventListener('input', () => {
      events.rows(ROW_STOPS[Number(this.rowSlider.input.value)]);
    });
    this.drift = toggle('Keep it turning', events.drift);
    const toggles = el('div', 'toggles');
    toggles.append(
      this.dots.root,
      this.others.root,
      this.lines.root,
      this.joins,
      this.rowSlider.root,
      this.drift.root,
    );

    root.append(header, this.dims, this.list, this.caption, this.sliders, toggles, this.hint);
  }

  private counts: readonly number[] = [];

  render(state: PanelState): void {
    const { layout } = state;
    this.counts = state.counts;

    for (const input of this.dims.querySelectorAll('input')) {
      input.checked = Number(input.value) === layout.dim;
    }

    // Rebuild the list of arrangements only when the dimension changes.
    if (this.listKey !== String(layout.dim)) {
      this.listKey = String(layout.dim);
      this.list.replaceChildren(
        ...layoutsIn(layout.dim).map((l) =>
          choice('arrangement', l.id, l.name, () => this.events.layout(l.id)),
        ),
      );
    }
    for (const input of this.list.querySelectorAll('input')) {
      input.checked = input.value === layout.id;
    }

    this.caption.textContent = layout.caption(state.params);

    const { input, value } = this.countSlider;
    input.min = '0';
    input.max = String(state.counts.length - 1);
    input.step = '1';
    input.value = String(state.counts.indexOf(state.count));
    value.textContent = formatNumber(state.count);

    // Rebuild the arrangement's own sliders only when they change shape, so a
    // slider being dragged is never replaced under the pointer.
    const paramKey = `${layout.id}:${state.count}:${state.paramDefs.map((d) => d.key).join()}`;
    if (this.paramKey !== paramKey) {
      this.paramKey = paramKey;
      this.paramSliders.replaceChildren(
        ...state.paramDefs.map((def, at) => {
          const s = slider(def.label);
          if (def.under) {
            s.root.classList.add('under');
            s.input.setAttribute('aria-label', `${state.paramDefs[at - 1]?.label ?? ''}, fine tuning`);
          }
          s.input.min = String(def.min);
          s.input.max = String(def.max);
          s.input.step = String(def.step);
          s.input.dataset.key = def.key;
          // The owner of the page hears of the change and draws every readout afresh.
          s.input.addEventListener('input', () => this.events.param(def.key, Number(s.input.value)));
          return s.root;
        }),
      );
    }
    for (const range of this.paramSliders.querySelectorAll('input')) {
      const def = state.paramDefs.find((d) => d.key === range.dataset.key)!;
      const current = state.params[def.key];
      if (Number(range.value) !== current) range.value = String(current);
      range.parentElement!.querySelector('output')!.textContent = read(def, state.params);
    }

    this.dots.input.checked = state.dots;
    this.others.input.checked = state.others;
    this.others.root.hidden = !state.dots;
    this.lines.input.checked = state.lines;
    this.joins.hidden = !state.lines;
    for (const input of this.joins.querySelectorAll('input')) {
      input.checked = input.value === state.join;
      // Side by side means nothing where many numbers share one cell, and
      // some arrangements have no straight rows.
      if (input.value === 'near') input.parentElement!.hidden = layout.reach === null;
      if (input.value === 'rows') input.parentElement!.hidden = !layout.lattice;
    }
    this.rowSlider.root.hidden = !state.lines || state.join !== 'rows';
    this.rowSlider.input.value = String(
      Math.max(0, ROW_STOPS.indexOf(state.rows as (typeof ROW_STOPS)[number])),
    );
    // Some arrangements have fewer rich rows than the slider asks for.
    this.rowSlider.value.textContent =
      state.rowsFound < state.rows
        ? state.rowsFound === 0
          ? 'none found'
          : `all ${formatNumber(state.rowsFound)}`
        : formatNumber(state.rows);
    this.drift.input.checked = state.drift;
    this.drift.root.hidden = layout.dim === 2;
    this.hint.textContent = HINTS[layout.dim];
  }
}
