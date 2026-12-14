// Small helpers shared by the in-browser audio engine. Pure functions only,
// so the engine stays testable in isolation.

/** Hand the main thread back between heavy passes so the progress bar moves. */
export function yieldToUi(): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function dbToLin(db: number): number {
  return Math.pow(10, db / 20);
}

export function linToDb(v: number): number {
  return 20 * Math.log10(v);
}

export function clamp(x: number, min: number, max: number): number {
  return x < min ? min : x > max ? max : x;
}
