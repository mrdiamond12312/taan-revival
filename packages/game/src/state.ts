import type { TMatchState } from './match';

/** A copy the rules may change. */
export const copyState = (state: TMatchState): TMatchState => ({
  ...state,
  characters: state.characters.map((character) => ({
    ...character,
    items: [...character.items],
    usedItems: [...character.usedItems],
    statuses: { ...character.statuses },
    score: { ...character.score },
    hurtBy: [...character.hurtBy],
    ghost: character.ghost && { ...character.ghost },
  })),
  craters: [...state.craters],
  boxes: [...state.boxes],
  gauges: { ...state.gauges },
  mission: state.mission && { ...state.mission },
});
