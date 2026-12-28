/** Puts something at the original's pixel position in a screen or dialog. */
export const place = (left: number, top: number, width?: number, height?: number) => ({
  position: 'absolute' as const,
  left,
  top,
  ...(width !== undefined && { width }),
  ...(height !== undefined && { height }),
});
