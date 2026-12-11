/** The small label and ring that mark the number under the pointer. */
export class Readout {
  private readonly head: HTMLElement;
  private readonly body: HTMLElement;
  private readonly note: HTMLElement;

  constructor(
    private readonly box: HTMLElement,
    private readonly ring: HTMLElement,
  ) {
    this.head = document.createElement('strong');
    this.body = document.createElement('span');
    this.note = document.createElement('span');
    this.note.className = 'note';
    box.append(this.head, this.body, this.note);
  }

  /**
   * `note` is a further line, used for the row a number is on. Without a
   * `ring` the label describes a whole row, not one dot.
   */
  show(head: string, body: string, prime: boolean, note = '', ring = true): void {
    this.head.textContent = head;
    this.body.textContent = body;
    this.note.textContent = note;
    this.note.hidden = note === '';
    this.box.classList.toggle('is-prime', prime);
    this.box.classList.toggle('is-row', !ring);
    this.ring.classList.toggle('is-prime', prime);
    this.box.hidden = false;
    this.ring.hidden = !ring;
  }

  /** Follow the dot. Coordinates are CSS pixels from the top left of the window. */
  moveTo(x: number, y: number): void {
    this.ring.style.transform = `translate(${x}px, ${y}px)`;
    // Keep the label on screen: flip it to the left of the dot near the right edge,
    // and above the dot near the bottom.
    const flipX = x > window.innerWidth - 260;
    const flipY = y > window.innerHeight - 90;
    this.box.style.transform = `translate(${x}px, ${y}px) translate(${flipX ? 'calc(-100% - 14px)' : '14px'}, ${flipY ? 'calc(-100% - 10px)' : '10px'})`;
  }

  hide(): void {
    this.box.hidden = true;
    this.ring.hidden = true;
  }
}
