import type { TLiveMatch, TMatchChange } from './protocol';

/**
 * What turns one JSON value into another: `[value]` puts a new one there, `[]` takes it away, and an
 * object goes on into the keys, or the places of an array, that changed.
 */
export type TChange = [] | [unknown] | { [key: string]: TChange };

type TBranch = Record<string, unknown>;

const isBranch = (value: unknown): value is TBranch => typeof value === 'object' && value !== null;

/** In a change of a list: where each of its things was before, or -1. The other keys are places after it. */
const MOVES = 'from';

/** Undefined unless all things have an id, and some have moved: as characters do every turn. */
const findMoves = (before: unknown[], after: unknown[]): number[] | undefined => {
  const places = new Map(
    before.map((item, place) => [isBranch(item) ? item.id : undefined, place]),
  );
  if (places.has(undefined) || places.size < before.length) return undefined;
  if (!after.every((item) => isBranch(item) && item.id !== undefined)) return undefined;
  const moves = after.map((item) => places.get((item as TBranch).id) ?? -1);
  const isInPlace = moves.every((from, place) => from === (place < before.length ? place : -1));
  return isInPlace && after.length >= before.length ? undefined : moves;
};
const move = (list: unknown[], moves: number[]): unknown[] => moves.map((from) => list[from]);

/** Undefined when both are the same. Like JSON, it takes a key that is undefined for a missing one. */
const compare = (before: unknown, after: unknown): TChange | undefined => {
  if (Object.is(before, after)) return undefined;
  if (after === undefined) return [];
  if (!isBranch(before) || !isBranch(after)) return [after];
  if (Array.isArray(before) !== Array.isArray(after)) return [after];
  const change: Record<string, TChange> = {};
  let base = before;
  if (Array.isArray(before) && Array.isArray(after)) {
    const moves = findMoves(before, after);
    if (moves) {
      change[MOVES] = [moves];
      base = move(before, moves) as unknown as TBranch;
    } else if (after.length < before.length) return [after];
  }
  for (const key of new Set([...Object.keys(base), ...Object.keys(after)])) {
    const inner = compare(base[key], after[key]);
    if (inner) change[key] = inner;
  }
  return Object.keys(change).length > 0 ? change : undefined;
};

export const findChange = (before: object, after: object): TChange => compare(before, after) ?? {};

/** Leaves `before` as it is. What did not change is shared by both. */
export const applyChange = (before: unknown, change: TChange): unknown => {
  if (Array.isArray(change)) return change[0];
  let after = { ...(before as TBranch) };
  let changes = Object.entries(change);
  if (Array.isArray(before)) {
    const moves = change[MOVES] as [number[]] | undefined;
    after = (moves ? move(before, moves[0]) : [...(before as unknown[])]) as unknown as TBranch;
    changes = changes.filter(([key]) => key !== MOVES);
  }
  for (const [key, inner] of changes) {
    if (Array.isArray(inner) && inner.length === 0) Reflect.deleteProperty(after, key);
    else after[key] = applyChange(after[key], inner);
  }
  return after;
};

type TKnown = { state: TLiveMatch['state']; version?: number };

/**
 * The match after an update: the same one when it has that already, as after `session:resume`.
 * Undefined when something before it was missed: ask for all of it then.
 */
export const followMatch = (
  match: TKnown | null | undefined,
  { since, version, change }: Pick<TMatchChange, 'since' | 'version' | 'change'>,
): Required<TKnown> | undefined => {
  if (match?.version === undefined) return undefined;
  if (match.version >= version) return match as Required<TKnown>;
  if (match.version !== since) return undefined;
  return { version, state: applyChange(match.state, change) as TKnown['state'] };
};
