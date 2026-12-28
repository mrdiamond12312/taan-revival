/** Reports the share of these that are over, whether they failed or not. */
export const watchLoading = (
  parts: Promise<unknown>[],
  onProgress: (share: number) => void,
): void => {
  let done = 0;
  const count = () => {
    done++;
    onProgress(done / parts.length);
  };
  for (const part of parts) part.then(count, count);
};

/** One share out of several, each worth the same. */
export const joinProgress = <T extends string>(
  names: readonly T[],
  onProgress: (share: number) => void,
): Record<T, (share: number) => void> => {
  const shares = new Map<T, number>();
  const report = (name: T) => (share: number) => {
    shares.set(name, share);
    onProgress([...shares.values()].reduce((sum, one) => sum + one, 0) / names.length);
  };
  return Object.fromEntries(names.map((name) => [name, report(name)])) as ReturnType<
    typeof joinProgress<T>
  >;
};
