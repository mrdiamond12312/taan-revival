export type TTick = {
  /** From 0 at the left end to 1 at the right one. */
  at: number;
  /** In parts. */
  value: number;
  kind: 'part' | 'half' | 'step';
};

/** The lines of a ruler with so many parts, each divided into so many steps. */
export const getTicks = (parts: number, steps: number): TTick[] =>
  Array.from({ length: parts * steps + 1 }, (_, index) => {
    const step = index % steps;
    return {
      at: index / (parts * steps),
      value: index / steps,
      kind: step === 0 ? 'part' : step * 2 === steps ? 'half' : 'step',
    };
  });
