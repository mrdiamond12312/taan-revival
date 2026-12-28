import {
  getTerms,
  isFitting,
  isSameDye,
  MAX_GEMS_BOUGHT,
  tryOn,
  type TSex,
  type TTerm,
} from '@taan/game';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { PATH } from '@/constants/path';
import { notify } from '@/helpers/notify';
import { t, translateMessage } from '@/helpers/translate';
import { getBuyProblem, getGiftProblem, getPoverty } from '@/pages/shop/helpers/get-buy-problem';
import { getOffers, TABS, type TOffer, type TShopTab } from '@/pages/shop/helpers/get-offers';
import { useBingoCatalog, useDyedPicture, useEquipment } from '@/services/art/services';
import { useProfile } from '@/services/auth/services';
import { useBingo } from '@/services/bingo/services';
import {
  type TPurchase,
  useAsk,
  useBuy,
  useGive,
  useShop,
  useWardrobe,
} from '@/services/wardrobe/services';

const PAGE_SIZE = 10;
const UNLIMITED = { gold: Infinity, silver: Infinity };

/** Something the player tries on, or would buy. `count` is of gems. Without `days` it is for good. */
type TChoice = { key: string; count: number; days?: number | undefined; dyes?: number[] };
export type TShopping = TChoice & {
  offer: TOffer;
  term: TTerm;
  /** Why it cannot be bought, or given, apart from the money. */
  problem: string | undefined;
  giftProblem: string | undefined;
};
type TWindow = 'buy' | 'give' | 'give-letter' | 'ask' | 'silver';

export const useShopPage = () => {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const shop = useShop();
  const wardrobe = useWardrobe();
  const bingo = useBingo();
  const equipment = useEquipment();
  const catalog = useBingoCatalog();
  const buy = useBuy();
  const give = useGive();
  const ask = useAsk();
  const [tab, setTab] = useState<TShopTab>(TABS[0]);
  const [subTabIndex, setSubTabIndex] = useState(0);
  const [chosenSex, setSex] = useState<TSex>();
  const [page, setPage] = useState(0);
  /** One of each type, the last chosen one last. */
  const [choices, setChoices] = useState<TChoice[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>();
  const [openWindow, setOpenWindow] = useState<TWindow>();

  const outfits = shop.data ?? [];
  const offers = getOffers(outfits, equipment, catalog);
  const owned = wardrobe.data?.owned ?? [];
  const ownedForGood = owned.filter((id) => !wardrobe.data?.expires[id]);
  const worn = wardrobe.data?.worn ?? [];
  const ownSex = profile?.sex ?? null;
  const sex = chosenSex ?? ownSex;
  const types = tab.subTabs[subTabIndex]?.types ?? [];
  const items = offers.filter(
    (offer) =>
      (types.length > 0 ? types.includes(offer.type) : offer.badge) && isFitting(offer, sex),
  );
  const findOutfit = ({ kind, id }: TOffer) =>
    kind === 'outfit' ? outfits.find((o) => o.id === id) : undefined;

  const lines = choices.flatMap((choice): TShopping[] => {
    const offer = offers.find(({ key }) => key === choice.key);
    const term = offer && getTerms(offer).find(({ days }) => days === choice.days);
    if (!offer || !term || !profile || !ownSex) return [];
    const outfit = findOutfit(offer);
    const ownDyes = outfit && (wardrobe.data?.dyes[outfit.id] ?? outfit.dyes);
    const dyes = choice.dyes ?? ownDyes;
    const buyer = {
      ...UNLIMITED,
      exp: profile.exp,
      sex: ownSex,
      owned: ownedForGood,
      // Colors alone are not sold for a while.
      isRecolored:
        term.days === undefined && outfit !== undefined && !isSameDye(outfit, dyes, ownDyes),
      cardCount: bingo.data?.cards.length ?? 0,
    };
    const isCountWrong = choice.count < 1 || choice.count > MAX_GEMS_BOUGHT;
    return [
      {
        ...choice,
        ...(dyes && { dyes }),
        offer,
        term,
        problem: isCountWrong
          ? t('Up to {count} at once', { count: MAX_GEMS_BOUGHT })
          : getBuyProblem(offer, buyer),
        giftProblem: getGiftProblem(offer, profile.exp),
      },
    ];
  });
  const sum = (isSilver: boolean) =>
    lines
      .filter(({ term }) => Boolean(term.isSilver) === isSilver)
      .reduce((total, { term, count }) => total + term.price * count, 0);
  const total = { gold: sum(false), silver: sum(true) };
  const poverty = profile && getPoverty(total, profile);

  // Clothes of the other sex do not fit the character that would show them.
  const tried = lines.flatMap(({ offer }) => {
    const outfit = findOutfit(offer);
    return outfit && isFitting(outfit, ownSex) ? outfit : [];
  });
  const selected = lines.find(({ key }) => key === selectedKey);
  const outfit = selected && findOutfit(selected.offer);
  const picture = useDyedPicture(selected?.offer.picture ?? '', outfit?.id ?? 0, selected?.dyes);
  const error = shop.error ?? wardrobe.error;

  const remove = (key: string) => {
    setChoices((all) => all.filter((choice) => choice.key !== key));
  };
  const change = (key: string, part: Partial<TChoice>) => {
    setChoices((all) =>
      all.map((choice) => (choice.key === key ? { ...choice, ...part } : choice)),
    );
  };
  const toPurchases = (isWorn: boolean): TPurchase[] =>
    lines.map(({ key, offer, count, days, dyes }) => ({
      key,
      kind: offer.kind,
      id: offer.id,
      count,
      isWorn,
      days,
      dyes,
    }));
  const close = () => {
    setOpenWindow(undefined);
  };
  const onDone = ({ key }: TPurchase) => {
    remove(key);
  };
  // Each is forgotten when a window opens.
  const failure = buy.error ?? give.error ?? ask.error;

  return {
    profile,
    tab,
    chooseTab: (next: TShopTab) => {
      setTab(next);
      setSubTabIndex(0);
      setPage(0);
    },
    subTabIndex,
    chooseSubTab: (index: number) => {
      setSubTabIndex(index);
      setPage(0);
    },
    sex,
    chooseSex: (next: TSex) => {
      setSex(next);
      setPage(0);
    },
    items: items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    page,
    pageCount: Math.max(1, Math.ceil(items.length / PAGE_SIZE)),
    setPage,
    owned,
    /** With what is tried on, to see how it looks. */
    outfit: tryOn(worn, tried, outfits),
    tried: tried.map(({ id }) => id),
    wornDyes: {
      ...wardrobe.data?.dyes,
      ...Object.fromEntries(
        lines.flatMap(({ offer, dyes }) => (findOutfit(offer) && dyes ? [[offer.id, dyes]] : [])),
      ),
    },
    jewelry: wardrobe.data?.jewelry ?? [],
    lines,
    selected: selected && { ...selected.offer, picture },
    /** What of it can be had in other colors, and the ones it would have. */
    dyeing:
      outfit && selected.dyes && selected.dyes.length > 0
        ? { item: outfit, dyes: selected.dyes }
        : undefined,
    chooseDyes: (dyes: number[]) => {
      if (selectedKey) change(selectedKey, { dyes });
    },
    selectedCard:
      selected?.offer.kind === 'card'
        ? catalog?.cards.find(({ id }) => id === selected.offer.id)
        : undefined,
    /** Adds something in place of another of its type. A second click takes it away again. */
    choose: (offer: TOffer) => {
      const { key, type, id } = offer;
      if (key === selected?.key) {
        remove(key);
        return;
      }
      setSelectedKey(key);
      if (lines.some((line) => line.key === key)) return;
      const isForGood = offer.kind === 'outfit' && ownedForGood.includes(id);
      const days = isForGood ? undefined : getTerms(offer)[0]?.days;
      const replaced = lines.filter(({ offer }) => offer.type === type).map((line) => line.key);
      setChoices([...choices.filter((o) => !replaced.includes(o.key)), { key, count: 1, days }]);
    },
    selectOutfit: (itemId: number) => {
      setSelectedKey(lines.find(({ offer }) => offer.id === itemId && findOutfit(offer))?.key);
    },
    remove,
    clear: () => {
      setChoices([]);
    },
    setCount: (key: string, count: number) => {
      change(key, { count });
    },
    setDays: (key: string, days: number | undefined) => {
      change(key, { days });
    },
    total,
    problem: selected?.problem ?? poverty,
    notice: error ? translateMessage(error.message) : shop.isPending ? t('Loading the shop') : '',
    openWindow,
    open: (next: TWindow) => {
      for (const mutation of [buy, give, ask]) mutation.reset();
      setOpenWindow(next);
    },
    close,
    windowProblem: failure
      ? translateMessage(failure.message)
      : openWindow === 'ask'
        ? undefined
        : poverty,
    isBusy: buy.isPending || give.isPending || ask.isPending,
    purchase: (isWorn: boolean) => {
      buy.mutate({ things: toPurchases(isWorn), onDone }, { onSuccess: close });
    },
    sendGift: (to: string, text: string) => {
      give.mutate(
        { to, text, things: toPurchases(false), onDone },
        {
          onSuccess: () => {
            close();
            notify.success(t('Your present is on its way to {name}', { name: to }));
          },
        },
      );
    },
    sendRequest: (to: string, text: string) => {
      ask.mutate(
        { to, text },
        {
          onSuccess: () => {
            close();
            notify.success(t('Asked {name}', { name: to }));
          },
        },
      );
    },
    // To the lobby, or from there to the room the player is in.
    leave: () => void navigate(PATH.LOBBY),
  };
};
