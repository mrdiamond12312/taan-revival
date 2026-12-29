import {
  CHARACTER_NAME,
  getSex,
  isFitting,
  PART,
  putOn,
  suggestOutfit,
  type TSex,
} from '@taan/game';
import { useState } from 'react';

import { t } from '@/helpers/translate';
import { useOutfits } from '@/services/art/services';
import type { TProfile } from '@/services/auth/api-services';
import { useCreateCharacter, useLogout } from '@/services/auth/services';

/** Nobody goes without these. */
const ALWAYS: number[] = [PART.hair, PART.eye, PART.mouth, PART.clothes];

export const useCharacter = (profile: TProfile) => {
  const id = String(profile.id);
  const outfits = (useOutfits() ?? []).filter(({ price }) => price !== undefined);
  const create = useCreateCharacter();
  const logout = useLogout();
  const [name, setName] = useState('');
  const [isNameWrong, setIsNameWrong] = useState(false);
  const [sex, setSex] = useState<TSex>(getSex(id));
  /** What was chosen for each sex, so that looking at the other one loses nothing. */
  const [chosen, setChosen] = useState<Partial<Record<TSex, number[]>>>({});
  /** The last one taken off of each type, for each sex: it goes into the bag. */
  const [takenOff, setTakenOff] = useState<Partial<Record<TSex, number[]>>>({});
  const [part, setPart] = useState<number>(PART.hair);

  const outfit = chosen[sex] ?? suggestOutfit(id, outfits, sex);
  const getChoices = (type: number) =>
    outfits.filter((item) => item.type === type && isFitting(item, sex));
  const getWorn = (type: number) => getChoices(type).find((item) => outfit.includes(item.id));
  const choose = (type: number, itemId: number | undefined) => {
    const item = getChoices(type).find((choice) => choice.id === itemId);
    const worn = getWorn(type);
    const next = item ? putOn(outfit, item, outfits) : outfit.filter((other) => other !== worn?.id);
    if (!item && worn) {
      setTakenOff({ ...takenOff, [sex]: putOn(takenOff[sex] ?? [], worn, outfits) });
    }
    setChosen({ ...chosen, [sex]: next });
  };

  return {
    id,
    name,
    changeName: (next: string) => {
      setName(next);
      setIsNameWrong(false);
      create.reset();
    },
    sex,
    setSex,
    outfit,
    part,
    setPart,
    getWorn,
    choices: getChoices(part),
    canBeEmpty: !ALWAYS.includes(part),
    choose,
    /** The one before or after, around the end. */
    step: (type: number, by: 1 | -1) => {
      const choices = getChoices(type);
      const index = choices.findIndex((item) => item.id === getWorn(type)?.id);
      setPart(type);
      choose(type, choices.at((index + by) % choices.length)?.id);
    },
    isNameWrong: isNameWrong || create.isError,
    problem: isNameWrong ? t('Use 2 to 12 letters, digits or underscores') : create.error?.message,
    isPending: create.isPending,
    submit: () => {
      const normalized = name.trim().normalize('NFC');
      if (!CHARACTER_NAME.test(normalized)) {
        setIsNameWrong(true);
        return;
      }
      const spare = outfits
        .filter((item) => takenOff[sex]?.includes(item.id) && !getWorn(item.type))
        .map((item) => item.id);
      create.mutate({ name: normalized, sex, outfit, spare });
    },
    logout: () => {
      logout.mutate();
    },
  };
};
