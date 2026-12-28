import { CHARACTER_NAME, MAX_SOUL_MATES, type TSoulMate } from '@taan/game';
import { Popconfirm } from 'antd';
import { useState } from 'react';

import AskDialog from '@/components/AskDialog';
import LevelBadge from '@/components/LevelBadge';
import SoulPointsDialog from '@/components/Messenger/components/SoulPointsDialog';
import Portrait from '@/components/Portrait';
import { PLACES } from '@/constants/places';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { usePlayerInfo } from '@/services/friends/services';
import { useInviteMate, useMates, useRemoveMate } from '@/services/mates/services';

const SLOT = { width: 387, height: 208 };
/** From the original's `msn_soul_setting.xml`, like all places in a slot. */
const LINE = 'border-b border-white/30 whitespace-nowrap';
const BUTTON = { left: 270, top: 185, width: 110 };

const Mate: React.FC<{ mate: TSoulMate }> = ({ mate }) => {
  const { data: player } = usePlayerInfo(mate.id);
  const removeMate = useRemoveMate();
  const facts = [
    [t('Since'), new Date(mate.since).toLocaleDateString('vi-VN')],
    [t('Soul points (total)'), mate.total.toLocaleString('vi-VN')],
    [t('Soul points (this week)'), mate.week.toLocaleString('vi-VN')],
  ];
  return (
    <>
      <LevelBadge level={mate.level} style={place(4, -8)} />
      <strong className="truncate font-normal" style={place(44, 1, 165)}>
        {mate.name} ({PLACES[mate.place]})
      </strong>
      <img src={getUiUrl('soul-shadow')} alt="" style={place(70, 180)} />
      {player && (
        <Portrait
          playerId={player.id}
          outfit={player.outfit}
          dyes={player.dyes}
          sex={player.sex}
          x={107}
          y={188}
        />
      )}
      <dl className="m-0 text-[13px]/[17px]">
        {facts.map(([label, value], index) => (
          <div key={label}>
            <dt className={LINE} style={place(220, 19 + index * 36, 160)}>
              {label}
            </dt>
            <dd
              className={`m-0 flex items-center gap-1 ${LINE}`}
              style={place(220, 37 + index * 36, 160)}
            >
              {index > 0 && <img src={getUiUrl('soul-icon')} alt="" className="h-4" />}
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <Popconfirm
        title={t('Part with your soul mate {name}?', { name: mate.name })}
        okText={t('OK')}
        cancelText={t('Cancel')}
        getPopupContainer={(node) => node.closest('dialog') ?? document.body}
        onConfirm={() => {
          removeMate.mutate(mate.id);
        }}
      >
        <button
          type="button"
          disabled={removeMate.isPending}
          className="glass-button"
          style={place(BUTTON.left, BUTTON.top, BUTTON.width)}
        >
          {t('Part ways')}
        </button>
      </Popconfirm>
    </>
  );
};

/** The original's two places for soul mates, and what their points are used for. */
const MatesTab: React.FC = () => {
  const { data, error } = useMates();
  const invite = useInviteMate();
  const [isInviting, setIsInviting] = useState(false);
  const [arePointsShown, setArePointsShown] = useState(false);
  if (!data) {
    return (
      <p role="status" className="text-center" style={place(0, 180, 394)}>
        {error?.message ?? t('Loading')}
      </p>
    );
  }
  return (
    <>
      {Array.from({ length: MAX_SOUL_MATES }, (_, index) => {
        const mate = data.mates[index];
        return (
          <section
            key={mate?.id ?? index}
            aria-label={mate?.name ?? t('No soul mate yet')}
            style={{
              ...place(4, index * (SLOT.height + 2), SLOT.width, SLOT.height),
              backgroundImage: `url(${getUiUrl(mate ? 'soul-mate' : 'soul-empty')})`,
            }}
          >
            {mate ? (
              <Mate mate={mate} />
            ) : (
              <button
                type="button"
                className="glass-button"
                style={place(BUTTON.left, BUTTON.top, BUTTON.width)}
                onClick={() => {
                  setIsInviting(true);
                }}
              >
                {t('Add soul mate')}
              </button>
            )}
          </section>
        );
      })}
      <button
        type="button"
        className="glass-button"
        style={place(224, 425, 165)}
        onClick={() => {
          setArePointsShown(true);
        }}
      >
        {t('Use soul points')}
      </button>
      {arePointsShown && (
        <SoulPointsDialog
          points={data.points}
          bonus={data.bonus}
          onClose={() => {
            setArePointsShown(false);
          }}
        />
      )}
      {isInviting && (
        <AskDialog
          label={t('Add soul mate')}
          text={t('Whom do you want as a soul mate? (2 at most)')}
          maxLength={12}
          isValid={(name) => CHARACTER_NAME.test(name)}
          isPending={invite.isPending}
          onSubmit={(name) => {
            invite.mutate(name, {
              onSuccess: () => {
                setIsInviting(false);
              },
            });
          }}
          onClose={() => {
            setIsInviting(false);
          }}
        />
      )}
    </>
  );
};

export default MatesTab;
