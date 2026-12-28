export interface Display {
  set(on: boolean): Promise<void>;
}

/** Stands in for the real monitor on a PC and in tests. */
export class SimulatedDisplay implements Display {
  readonly calls: boolean[] = [];

  async set(on: boolean): Promise<void> {
    this.calls.push(on);
  }
}
