import {
  canExpel,
  CHARACTER_NAME,
  GUILD_LEVEL,
  GUILD_NAME,
  GUILD_PRICE,
  GUILD_ROLES,
  MAX_GUILD_NOTICE,
} from '@taan/game';
import { Popconfirm } from 'antd';
import { useState } from 'react';

import AskDialog from '@/components/AskDialog';
import ConfirmIcon from '@/components/ConfirmIcon';
import Digits from '@/components/Digits';
import MemberRow from '@/components/Messenger/components/MemberRow';
import type { TTabProps } from '@/components/Messenger/components/MessengerDialog';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useProfile } from '@/services/auth/services';
import {
  useCreateGuild,
  useGuild,
  useInviteMember,
  useRemoveMember,
  useSetNotice,
  useSetRole,
} from '@/services/guild/services';

const ROLE_NAMES = {
  master: t('Guild master'),
  vice: t('Vice master'),
  member: t('Members'),
};

/** The player's guild, or the way to found one. The places are from its `guild_setting.xml`. */
const GuildTab: React.FC<TTabProps> = ({ onWhisper, onInfo }) => {
  const { data: guild, error } = useGuild(true);
  const ownId = String(useProfile().data?.id);
  const create = useCreateGuild();
  const invite = useInviteMember();
  const setNotice = useSetNotice();
  const { mutate: setRole } = useSetRole();
  const { mutate: remove } = useRemoveMember();
  const [asked, setAsked] = useState<'create' | 'invite' | 'notice'>();
  const close = () => {
    setAsked(undefined);
  };
  const ownRole = guild?.members.find(({ id }) => id === ownId)?.role ?? 'member';
  const isLeading = ownRole !== 'member';

  return (
    <>
      <strong
        className="text-center font-normal"
        style={{
          ...place(2, 5, 391, 20),
          borderImage: `url(${getUiUrl('frame-shade')}) 3 30 fill / 3px 30px`,
        }}
      >
        {guild && `[${guild.name}]`}
        {guild === null && t('No guild')}
        {guild === undefined && (error?.message ?? t('Loading'))}
      </strong>
      <div
        style={{ ...place(4, 26, 387, 20), backgroundImage: `url(${getUiUrl('guild-points')})` }}
      >
        {guild && (
          <>
            <span className="sr-only">{t('Rank')}</span>
            <span style={place(38, 3)}>
              <Digits art="guild-rank" value={guild.rank} />
            </span>
            <span className="sr-only">{t('Guild points')}</span>
            <span style={place(330, 3)}>
              <Digits art="guild-points" value={guild.points} />
            </span>
          </>
        )}
      </div>
      <div className="game-scroll" style={place(2, 46, 390, 278)}>
        {guild &&
          GUILD_ROLES.map((role) => {
            const members = guild.members.filter((member) => member.role === role);
            const here = members.filter((member) => member.place !== 'offline');
            return (
              <details key={role} open className="group">
                <summary className="flex h-6.5 cursor-pointer list-none items-center gap-1 border-b border-white/30 px-1">
                  <img src={getUiUrl('group-closed')} alt="" className="group-open:hidden" />
                  <img src={getUiUrl('group-open')} alt="" className="hidden group-open:block" />
                  {ROLE_NAMES[role]} ({here.length}/{members.length})
                </summary>
                <ul>
                  {members.map((member) => (
                    <MemberRow
                      key={member.id}
                      player={member}
                      onWhisper={
                        onWhisper && member.id !== ownId
                          ? () => {
                              onWhisper(member.name);
                            }
                          : undefined
                      }
                      onInfo={() => {
                        onInfo(member.id);
                      }}
                    >
                      {ownRole === 'master' && role !== 'master' && (
                        <>
                          <ConfirmIcon
                            icon="crown"
                            label={t('Make {name} the guild master', { name: member.name })}
                            question={t('Make {name} the guild master? You will be a member.', {
                              name: member.name,
                            })}
                            onConfirm={() => {
                              setRole({ id: member.id, role: 'master' });
                            }}
                          />
                          <ConfirmIcon
                            icon={role === 'vice' ? 'down' : 'up'}
                            label={t(
                              role === 'vice'
                                ? 'Make {name} a member'
                                : 'Make {name} a vice master',
                              { name: member.name },
                            )}
                            question={t(
                              role === 'vice'
                                ? 'Make {name} a member?'
                                : 'Make {name} a vice master?',
                              { name: member.name },
                            )}
                            onConfirm={() => {
                              setRole({ id: member.id, role: role === 'vice' ? 'member' : 'vice' });
                            }}
                          />
                        </>
                      )}
                      {canExpel(ownRole, role) && (
                        <ConfirmIcon
                          icon="no"
                          label={t('Send {name} out of the guild', { name: member.name })}
                          question={t('Send {name} out of the guild?', { name: member.name })}
                          onConfirm={() => {
                            remove(member.id);
                          }}
                        />
                      )}
                    </MemberRow>
                  ))}
                </ul>
              </details>
            );
          })}
        {guild === null && (
          <p className="m-0 px-4 py-6 text-center whitespace-pre-line">
            {t('A guild takes level {level} and {price} gold.', {
              level: GUILD_LEVEL,
              price: GUILD_PRICE.toLocaleString('vi-VN'),
            })}
          </p>
        )}
      </div>
      <p
        aria-label={t('Guild notice')}
        className="glass-text m-0 overflow-y-auto text-xs wrap-anywhere"
        style={place(4, 326, 387, 70)}
      >
        {guild?.notice}
      </p>
      {guild === null && (
        <button
          type="button"
          className="glass-button"
          style={place(5, 405, 80)}
          onClick={() => {
            setAsked('create');
          }}
        >
          {t('Found a guild')}
        </button>
      )}
      {guild && (
        <Popconfirm
          title={t(
            guild.members.length === 1
              ? 'Leave? The guild ends with its last member.'
              : 'Leave the guild? You may not join one for 3 days.',
          )}
          okText={t('OK')}
          cancelText={t('Cancel')}
          getPopupContainer={(node) => node.closest('dialog') ?? document.body}
          onConfirm={() => {
            remove(ownId);
          }}
        >
          <button type="button" className="glass-button" style={place(5, 405, 80)}>
            {t('Leave the guild')}
          </button>
        </Popconfirm>
      )}
      {guild && isLeading && (
        <>
          <button
            type="button"
            className="glass-button"
            style={place(208, 405, 88)}
            onClick={() => {
              setAsked('notice');
            }}
          >
            {t('Guild notice')}
          </button>
          <button
            type="button"
            className="glass-button"
            style={place(300, 405, 90)}
            onClick={() => {
              setAsked('invite');
            }}
          >
            {t('Invite to the guild')}
          </button>
        </>
      )}
      {asked === 'create' && (
        <AskDialog
          label={t('Found a guild')}
          text={t('The name of the guild. It takes level {level} and {price} gold.', {
            level: GUILD_LEVEL,
            price: GUILD_PRICE.toLocaleString('vi-VN'),
          })}
          maxLength={12}
          isValid={(name) => GUILD_NAME.test(name)}
          isPending={create.isPending}
          onSubmit={(name) => {
            create.mutate(name, { onSuccess: close });
          }}
          onClose={close}
        />
      )}
      {asked === 'invite' && (
        <AskDialog
          label={t('Invite to the guild')}
          text={t('Whom do you want to invite?')}
          maxLength={12}
          isValid={(name) => CHARACTER_NAME.test(name)}
          isPending={invite.isPending}
          onSubmit={(name) => {
            invite.mutate(name, { onSuccess: close });
          }}
          onClose={close}
        />
      )}
      {asked === 'notice' && (
        <AskDialog
          label={t('Guild notice')}
          text={t('What should every member read?')}
          initial={guild?.notice}
          maxLength={MAX_GUILD_NOTICE}
          isValid={() => true}
          isPending={setNotice.isPending}
          onSubmit={(notice) => {
            setNotice.mutate(notice, { onSuccess: close });
          }}
          onClose={close}
        />
      )}
    </>
  );
};

export default GuildTab;
