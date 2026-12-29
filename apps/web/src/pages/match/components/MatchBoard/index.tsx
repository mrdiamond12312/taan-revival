import { getItemSlots, hasItems, MAX_CHARGE } from '@taan/game';
import { Alert } from 'antd';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import GameScreen from '@/components/GameScreen';
import Messenger from '@/components/Messenger';
import OptionsDialog from '@/components/OptionsDialog';
import { RULER_HEIGHT } from '@/helpers/fit-ui';
import { place } from '@/helpers/place';
import { t, translateMessage } from '@/helpers/translate';
import AimPanel from '@/pages/match/components/MatchBoard/components/AimPanel';
import BuffIcon from '@/pages/match/components/MatchBoard/components/BuffIcon';
import ItemSlots from '@/pages/match/components/MatchBoard/components/ItemSlots';
import MatchChat from '@/pages/match/components/MatchBoard/components/MatchChat';
import MatchLoading from '@/pages/match/components/MatchBoard/components/MatchLoading';
import MatchResult from '@/pages/match/components/MatchBoard/components/MatchResult';
import Minimap from '@/pages/match/components/MatchBoard/components/Minimap';
import MissionPanel from '@/pages/match/components/MatchBoard/components/MissionPanel';
import Ruler from '@/pages/match/components/MatchBoard/components/Ruler';
import SpecialButton from '@/pages/match/components/MatchBoard/components/SpecialButton';
import StatusIcons from '@/pages/match/components/MatchBoard/components/StatusIcons';
import StatusOrb from '@/pages/match/components/MatchBoard/components/StatusOrb';
import TeamGauge from '@/pages/match/components/MatchBoard/components/TeamGauge';
import TouchControls from '@/pages/match/components/MatchBoard/components/TouchControls';
import TurnPanel from '@/pages/match/components/MatchBoard/components/TurnPanel';
import TurnTimer from '@/pages/match/components/MatchBoard/components/TurnTimer';
import WindGauge from '@/pages/match/components/MatchBoard/components/WindGauge';
import {
  type TMatchBoardProps,
  useMatchBoard,
} from '@/pages/match/components/MatchBoard/hooks/useMatchBoard';

const MatchBoard: React.FC<TMatchBoardProps> = (props) => {
  const {
    containerRef,
    error,
    controls,
    state,
    clock,
    me,
    active,
    isMyTurn,
    canAim,
    isGhost,
    isCameraFree,
    toggleCamera,
    canUseItems,
    applyItem,
    dropItem,
    canUseSpecial,
    applySpecial,
    isResultShown,
    minimapRefs,
    isLoading,
    loadedShare,
    loading,
    lookAt,
    areOptionsOpen,
    setAreOptionsOpen,
    isRulerShown,
    isLeaveAsked,
    setIsLeaveAsked,
    isLeaving,
    leave,
    backToRoom,
    onHover,
    onHoverEnd,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  } = useMatchBoard(props);

  return (
    <div
      // The frame around the screen goes around the ruler too.
      className={`group/match relative touch-manipulation select-none [-webkit-touch-callout:none] ${isRulerShown ? '[--ruler-height:32px] [--ui-scale:var(--ruler-scale)]' : ''}`}
      style={{
        height: isRulerShown ? `calc(100% - ${RULER_HEIGHT}px * var(--ruler-scale))` : '100%',
      }}
    >
      <div
        className="absolute inset-x-0 top-0 [--screen-height:var(--match-height)] [--ui-scale:var(--match-scale)]"
        style={{
          height: `calc(100dvh - ${isRulerShown ? RULER_HEIGHT : 0}px * var(--match-scale))`,
        }}
      >
        <GameScreen>
          <div
            className="absolute inset-0 overflow-hidden text-white"
            onPointerMove={onHover}
            onPointerLeave={onHoverEnd}
          >
            <div
              ref={containerRef}
              role="img"
              aria-label={t('The match. Drag to look around.')}
              className="absolute inset-0 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
            {error && (
              <Alert
                className="absolute inset-x-0 top-0"
                type="error"
                showIcon
                title={translateMessage(error)}
              />
            )}
            <span role="status" className="sr-only">
              {active && (isMyTurn ? t('Your turn') : t("{name}'s turn", { name: active.name }))}
            </span>

            {state && (
              <>
                {active && <TurnPanel active={active} />}
                {clock && !state.winner && (
                  <div className="text-center" style={place(94, 60, 100)}>
                    <TurnTimer endsAt={clock.endsAt} stoppedAt={clock.stoppedAt} />
                  </div>
                )}
                <GameButton
                  art="skip"
                  label={t('Pass (F9)')}
                  disabled={!isMyTurn}
                  style={place(103, 119)}
                  onClick={controls?.pass}
                />
                <WindGauge wind={state.wind} lastWind={active?.lastWind ?? 0} />
                <Minimap
                  map={props.map}
                  state={state}
                  playerId={props.playerId}
                  {...minimapRefs}
                  onLook={(x, y) => {
                    lookAt?.(x, y);
                  }}
                />
                {state.mission && <MissionPanel state={state} mission={state.mission} />}
                {isGhost && (
                  <button
                    type="button"
                    className="glass-button"
                    style={place(628, 44, 128, 32)}
                    onClick={toggleCamera}
                  >
                    {isCameraFree ? t('Follow the shots') : t('Free camera')}
                  </button>
                )}
                {isGhost && !me?.ghost?.target && (
                  <p
                    className="m-0 text-center text-sm font-bold [text-shadow:0_0_4px_#000,0_0_4px_#000]"
                    style={place(312, 160, 400)}
                  >
                    {t(
                      'You are a ghost: click where you want to fly and collect items for your team.',
                    )}
                  </p>
                )}
              </>
            )}
            {state && !isResultShown && <MatchChat />}
            <GameButton
              art="menu-option"
              label={t('Options')}
              style={{ ...place(752, 4), width: 32, height: 32 }}
              onClick={() => {
                setAreOptionsOpen(true);
              }}
            />
            {areOptionsOpen && (
              <OptionsDialog
                onClose={() => {
                  setAreOptionsOpen(false);
                }}
              />
            )}

            <div style={{ ...place(0, 0, 1024, 128), top: 'auto', bottom: 0 }}>
              <StatusOrb me={me} />
              {controls && <AimPanel controls={controls} turn={state?.turn} />}
              {active && (
                <div className="flex items-end gap-0.5" style={place(190, 45, undefined, 38)}>
                  {active.usedItems.map((itemId, index) => (
                    <BuffIcon key={index} itemId={itemId} shooter={active} />
                  ))}
                  <StatusIcons character={active} />
                </div>
              )}
              {me && (
                <SpecialButton
                  weaponId={me.weaponId}
                  isReady={me.charge === MAX_CHARGE && me.health > 0}
                  isDisabled={!canUseSpecial}
                  onUse={applySpecial}
                />
              )}
              {me && state && hasItems(state.mode) && (
                <ItemSlots
                  me={me}
                  count={getItemSlots(me)}
                  isDisabled={!canUseItems}
                  onUse={applyItem}
                  onDrop={dropItem}
                />
              )}
              {me && state && !hasItems(state.mode) && <TeamGauge value={state.gauges[me.team]} />}
              <GameButton
                art="quest"
                label={t('{name} (not available yet)', { name: t('Quests') })}
                disabled
                style={place(977, 29)}
              />
              <Messenger art="messenger" style={place(989, 59)} />
              <GameButton
                art="give-up"
                label={t('Give up and leave')}
                disabled={isLeaving}
                style={place(985, 93)}
                onClick={() => {
                  setIsLeaveAsked(true);
                }}
              />
            </div>
          </div>
        </GameScreen>
        {isRulerShown && state && !isResultShown && <Ruler />}
        {controls && !isResultShown && (
          <TouchControls controls={controls} isMyTurn={isMyTurn} canAim={canAim} />
        )}

        {isLeaveAsked && (
          <GameDialog
            label={t('Give up and leave')}
            width={320}
            height={130}
            onClose={() => {
              setIsLeaveAsked(false);
            }}
          >
            <div className="parchment absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center text-base">
              {t('Give up this match and leave the room?')}
              <div className="flex gap-8 text-lg">
                <button type="button" className="word-button" disabled={isLeaving} onClick={leave}>
                  {t('OK')}
                </button>
                <button
                  type="button"
                  className="word-button"
                  onClick={() => {
                    setIsLeaveAsked(false);
                  }}
                >
                  {t('Cancel')}
                </button>
              </div>
            </div>
          </GameDialog>
        )}
      </div>

      {/* Whole screens that scale themselves: inside the one above they would be scaled twice. */}
      {isLoading && !error && (
        <div className="absolute inset-0">
          <MatchLoading
            state={props.update.state}
            share={loadedShare}
            loading={{ ...loading, [props.playerId]: Math.round(loadedShare * 100) }}
          />
        </div>
      )}
      {isResultShown && state?.winner && (
        <div className="absolute inset-0">
          <MatchResult
            state={state}
            winner={state.winner}
            playerId={props.playerId}
            onClose={backToRoom}
          />
        </div>
      )}
    </div>
  );
};

export default MatchBoard;
