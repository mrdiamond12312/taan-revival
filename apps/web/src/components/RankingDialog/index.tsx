import { getLevel, MEDALS, type TRankingQuery } from '@taan/game';
import { type SyntheticEvent, useState } from 'react';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import GuildBar from '@/components/GuildBar';
import LevelBadge from '@/components/LevelBadge';
import Portrait from '@/components/Portrait';
import { MEDAL_NAMES } from '@/constants/medals';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useProfile } from '@/services/auth/services';
import { usePlayerInfo } from '@/services/friends/services';
import { useRanking } from '@/services/ranking/services';

const ROW_HEIGHT = 28;
/** Of the lines next to the picture of the character. */
const FACT_HEIGHT = 23;

const toText = (value: number) => value.toLocaleString('vi-VN');
const getArrow = (change: number) => (change > 0 ? 'up' : change < 0 ? 'down' : 'equal');

/** Everyone by experience, as it was at 3:00, and whoever is chosen among them. */
const RankingDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const ownId = String(useProfile().data?.id);
  const [query, setQuery] = useState<TRankingQuery>({ page: 0 });
  const [isByRank, setIsByRank] = useState(false);
  const [wanted, setWanted] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const { data, error } = useRanking(query);
  const shownId = selectedId ?? data?.foundId ?? ownId;
  const { data: player } = usePlayerInfo(shownId);
  const { data: own } = usePlayerInfo(ownId);
  const page = data?.page ?? 0;
  const last = Math.max(0, (data?.pageCount ?? 1) - 1);
  const search = (event: SyntheticEvent) => {
    event.preventDefault();
    const text = wanted.trim();
    if (!text) return;
    setSelectedId(undefined);
    setQuery(isByRank ? { rank: Number(text) } : { name: text });
  };
  const go = (next: number) => () => {
    setQuery({ page: next });
  };
  const facts = player && [
    [t('Level'), toText(getLevel(player.exp))],
    // Without dots, unlike in the list, as in the original.
    [t('Experience'), String(player.exp)],
    [t('Rank'), player.rank === null ? '-' : toText(player.rank)],
    // For the original's teams, which are not here.
    undefined,
    ...MEDALS.map((medal) => [t(MEDAL_NAMES[medal]), toText(player.medals[medal])]),
  ];
  const title = t(isByRank ? 'Search by rank' : 'Search by name');

  return (
    <GameDialog
      art="dialog-ranking"
      label={t('Ranking')}
      width={936}
      height={606}
      onClose={onClose}
    >
      {/* The only tab here, as it looks when chosen. */}
      <span
        style={{
          ...place(53, 40, 84, 32),
          backgroundImage: `url(${getUiUrl('button-ranking-tab')})`,
          backgroundPositionY: -64,
        }}
      />
      <form onSubmit={search}>
        <img
          src={getUiUrl(isByRank ? 'ranking-by-rank' : 'ranking-by-name')}
          alt=""
          style={place(422, 82)}
        />
        <GameButton
          art="ranking-by"
          label={t(isByRank ? 'Search by name' : 'Search by rank')}
          style={place(483, 81)}
          onClick={() => {
            setIsByRank(!isByRank);
            setWanted('');
          }}
        />
        <input
          aria-label={title}
          title={title}
          autoComplete="off"
          inputMode={isByRank ? 'numeric' : 'text'}
          maxLength={isByRank ? 9 : 12}
          value={wanted}
          className="bg-transparent px-1 font-readable text-[13px] text-white outline-none focus-visible:bg-white/15"
          style={place(504, 83, 100, 18)}
          onChange={({ target: { value } }) => {
            setWanted(isByRank ? value.replace(/\D/g, '') : value);
          }}
        />
        <GameButton type="submit" art="ranking-search" label={t('Search')} style={place(605, 81)} />
      </form>
      <img src={getUiUrl('ranking-head')} alt="" className="max-w-none" style={place(61, 117)} />
      <span className="text-sm text-white" style={place(168, 118)}>
        <span className="sr-only">{t('Your rank')}: </span>
        {/* A search that finds nobody brings no page, and so no rank. */}
        {data?.ownRank ?? own?.rank ?? '-'}
      </span>
      <small className="text-right text-xs text-[#ffc872]" style={place(256, 122, 354)}>
        {t('* The ranking is updated every day at 3:00')}
      </small>
      <ol className="font-readable text-[13px] text-black" style={place(62, 166, 561, 280)}>
        {data?.rows.map(({ id, name, rank, change, exp }) => (
          <li key={id} style={{ height: ROW_HEIGHT }}>
            <button
              type="button"
              aria-pressed={id === shownId}
              className="relative block size-full cursor-pointer leading-7 hover:bg-white/30"
              style={{
                // Only the inside of the picture, stretched: its dark edge is not drawn.
                borderImage:
                  id === shownId
                    ? `url(${getUiUrl('ranking-selected')}) 1 fill / 0 stretch`
                    : undefined,
              }}
              onClick={() => {
                setSelectedId(id);
              }}
            >
              <span style={place(0, 0, 111)}>{rank}</span>
              <img
                src={getUiUrl(`ranking-${getArrow(change)}`)}
                alt={change === 0 ? '' : t(change < 0 ? 'Down' : 'Up')}
                style={place(153, 6)}
              />
              <span className="text-right" style={place(170, 0, 28)}>
                {Math.abs(change)}
              </span>
              <LevelBadge level={getLevel(exp)} style={place(222, -7)} />
              <span className="truncate text-left" style={place(262, 0, 130)}>
                {name}
              </span>
              <span className="text-right" style={place(396, 0, 149)}>
                {toText(exp)}
              </span>
            </button>
          </li>
        ))}
        {!data?.rows.length && (
          <li role="status" className="py-10 text-center">
            {error?.message ?? t(data ? 'Nobody is ranked yet' : 'Loading')}
          </li>
        )}
      </ol>
      <GameButton
        art="ranking-first"
        label={t('First page')}
        // It leads back from a search that found nobody.
        disabled={page === 0 && !error}
        style={place(237, 466)}
        onClick={go(0)}
      />
      <GameButton
        art="ranking-previous"
        label={t('Previous page')}
        disabled={page === 0}
        style={place(262, 466)}
        onClick={go(page - 1)}
      />
      <span className="text-center text-sm text-white" style={place(290, 470, 105)}>
        {page + 1}/{last + 1}
      </span>
      <GameButton
        art="ranking-next"
        label={t('Next page')}
        disabled={page >= last}
        style={place(394, 466)}
        onClick={go(page + 1)}
      />
      <GameButton
        art="ranking-last"
        label={t('Last page')}
        disabled={page >= last}
        style={place(420, 466)}
        onClick={go(last)}
      />

      <img src={getUiUrl('ranking-labels')} alt="" style={place(654, 295)} />
      {player && (
        <section aria-label={t('View info')} className="font-readable text-[13px] text-black">
          <LevelBadge level={getLevel(player.exp)} style={place(660, 74)} />
          <strong className="truncate font-normal" style={place(700, 83, 164)}>
            {player.name}
          </strong>
          {player.guild && (
            <GuildBar
              art="guild-bar-ranking"
              name={player.guild}
              style={place(655, 104, 212, 20)}
            />
          )}
          <Portrait
            playerId={player.id}
            outfit={player.outfit}
            dyes={player.dyes}
            sex={player.sex}
            x={760}
            y={274}
          />
          <dl className="m-0">
            {facts?.map(
              (fact, index) =>
                fact && (
                  <div key={fact[0]}>
                    <dt className="sr-only">{fact[0]}</dt>
                    <dd
                      className="m-0 text-right leading-5"
                      style={place(720, 302 + index * FACT_HEIGHT, 137)}
                    >
                      {fact[1]}
                    </dd>
                  </div>
                ),
            )}
          </dl>
        </section>
      )}
      <GameButton art="ok" label={t('Close')} style={place(800, 526)} onClick={onClose} />
    </GameDialog>
  );
};

export default RankingDialog;
