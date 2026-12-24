/** A binary min-heap of values with numeric priorities. */
export class MinHeap<T> {
  readonly #entries: { readonly priority: number; readonly value: T }[] = [];

  push(priority: number, value: T): void {
    const entries = this.#entries;
    entries.push({ priority, value });
    let i = entries.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (entries[parent]!.priority <= entries[i]!.priority) break;
      this.#swap(i, parent);
      i = parent;
    }
  }

  pop(): { readonly priority: number; readonly value: T } | undefined {
    const entries = this.#entries;
    const top = entries[0];
    const last = entries.pop();
    if (entries.length === 0 || last === undefined) return top;
    entries[0] = last;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      let least = i;
      if (left < entries.length && entries[left]!.priority < entries[least]!.priority) least = left;
      if (left + 1 < entries.length && entries[left + 1]!.priority < entries[least]!.priority) least = left + 1;
      if (least === i) return top;
      this.#swap(i, least);
      i = least;
    }
  }

  #swap(a: number, b: number): void {
    const entries = this.#entries;
    [entries[a], entries[b]] = [entries[b]!, entries[a]!];
  }
}
