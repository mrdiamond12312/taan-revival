import {
  followMatch,
  type TInvitation,
  type TLiveMatch,
  type TLoading,
  type TLobbyPlayer,
  type TMatchEvent,
  type TMatchState,
  type TProposal,
  type TResultCard,
  type TRoom,
  type TRoomSummary,
  unpackEvents,
} from '@taan/game';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { notify } from '@/helpers/notify';
import { t } from '@/helpers/translate';
import { PROFILE_KEY } from '@/services/auth/api-path';
import type { TProfile } from '@/services/auth/api-services';
import { addChatLine, CHAT_KEY, type TChatLine } from '@/services/chat/lines';
import { FRIENDS_KEY } from '@/services/friends/api-path';
import { GUILD_KEY } from '@/services/guild/api-path';
import { MAIL_KEY } from '@/services/mail/api-path';
import { MATES_KEY } from '@/services/mates/api-path';
import { LOBBY_PLAYERS_KEY, ROOMS_KEY } from '@/services/rooms/api-path';
import { answerProposal, resumeSession } from '@/services/session/api-services';
import { socket } from '@/services/socket';
import { API_ENDPOINTS as WARDROBE_ENDPOINTS } from '@/services/wardrobe/api-path';

/** The events that led to a state, empty when there is nothing to play back. */
export type TMatchUpdate = {
  state: TMatchState;
  /** Which the next update of the server has to follow. */
  version?: number;
  events: TMatchEvent[];
  /** On this computer's clock. */
  turnEndsAt: number;
  /** Someone still loads the match: it has not begun. */
  isLoading?: boolean;
};

const toUpdate = (
  { state, version, turnEndsIn, isLoading }: Omit<TLiveMatch, 'loading'>,
  events: TMatchEvent[],
): TMatchUpdate => ({
  state,
  version,
  isLoading,
  events,
  turnEndsAt: Date.now() + turnEndsIn,
});

/** Where this player is. The server pushes every change. */
export type TSession = {
  room: TRoom | null;
  match: TMatchUpdate | null;
  /** How much of the match everyone has. Apart from it, as a new `match` is played back. */
  loading?: TLoading;
  /** The time of a turn that stood still, or does. On this computer's clock. */
  clock?: { turn: number; endsAt: number; stoppedAt?: number };
  /** Those turned over after the last match. `endsAt` is on this computer's clock. */
  cards?: { cards: TResultCard[]; endsAt: number };
  /** The last one, until it is answered. */
  invitation?: TInvitation;
  /** To be a soul mate or to join a guild. The last one too. */
  proposal?: TProposal;
};

export const SESSION_KEY = ['session'];
/**
 * Every update counts, even one that says the same as the last: the server answers like that to
 * each step against a wall, and whoever waits for the answer would otherwise wait forever.
 */
export const SESSION_OPTIONS = { structuralSharing: false };

/** Undefined until the server has said where the player is. */
export const useSession = () => useQuery<TSession>({ queryKey: SESSION_KEY, queryFn: skipToken });

export const useUpdateSession = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (change: Partial<TSession>) => {
      queryClient.setQueryData<TSession>(
        SESSION_KEY,
        (session) => session && { ...session, ...change },
      );
    },
    [queryClient],
  );
};

/** An answer that came too late is not worth asking for again. */
export const useAnswerProposal = () => {
  const updateSession = useUpdateSession();
  return useMutation({
    mutationFn: answerProposal,
    onSettled: () => {
      updateSession({ proposal: undefined });
    },
  });
};

/** The list with one of it changed, added at its end, or gone. */
const put = <T extends { id: string }>(list: T[], id: string, item: T | undefined): T[] => {
  if (!item) return list.filter((other) => other.id !== id);
  return list.some((other) => other.id === id)
    ? list.map((other) => (other.id === id ? item : other))
    : [...list, item];
};

/** Keeps the socket open while mounted, and the session and the rooms up to date with it. */
export const useSessionSync = () => {
  const queryClient = useQueryClient();
  const updateSession = useUpdateSession();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    let isActive = true;
    const getSession = () => queryClient.getQueryData<TSession>(SESSION_KEY);
    const onConnect = async () => {
      try {
        const { room, match } = await resumeSession();
        if (!isActive) return;
        queryClient.setQueryData<TSession>(SESSION_KEY, {
          room,
          match: match && toUpdate(match, []),
          loading: match?.loading,
        });
        setProblem(undefined);
        await Promise.all(
          [FRIENDS_KEY, MAIL_KEY, MATES_KEY, GUILD_KEY].map((queryKey) =>
            queryClient.invalidateQueries({ queryKey }),
          ),
        );
      } catch (error) {
        if (isActive) setProblem(error instanceof Error ? error.message : String(error));
      }
    };
    /** After an update that does not follow the last one: the next may be a turn away. */
    const catchUp = async () => {
      try {
        const { room, match } = await resumeSession();
        if (isActive) {
          updateSession({ room, match: match && toUpdate(match, []), loading: match?.loading });
        }
      } catch (error) {
        if (isActive) setProblem(error instanceof Error ? error.message : String(error));
      }
    };
    socket.on('connect', () => void onConnect());
    socket.on('disconnect', () => {
      setProblem(
        socket.active
          ? t('Connection lost. Reconnecting…')
          : t('The server closed the connection. The game may be open in another tab.'),
      );
    });
    socket.on('connect_error', (error) => {
      setProblem(t('Could not connect: {reason}', { reason: error.message }));
    });
    socket.on('room:list', (rooms) => {
      queryClient.setQueryData(ROOMS_KEY, rooms);
    });
    socket.on('room:listed', ({ id, room }) => {
      queryClient.setQueryData<TRoomSummary[]>(ROOMS_KEY, (rooms) => rooms && put(rooms, id, room));
    });
    socket.on('lobby:players', (players) => {
      queryClient.setQueryData(LOBBY_PLAYERS_KEY, players);
    });
    socket.on('lobby:joined', (player) => {
      queryClient.setQueryData<TLobbyPlayer[]>(
        LOBBY_PLAYERS_KEY,
        (players) => players && put(players, player.id, player),
      );
    });
    socket.on('lobby:left', (id) => {
      queryClient.setQueryData<TLobbyPlayer[]>(
        LOBBY_PLAYERS_KEY,
        (players) => players && put(players, id, undefined),
      );
    });
    socket.on('room:changed', (room) => {
      updateSession({ room });
    });
    socket.on('room:kicked', () => {
      updateSession({ room: null, match: null });
      notify.info(t('The host sent you back to the lobby'));
    });
    socket.on('room:invited', (invitation) => {
      updateSession({ invitation });
    });
    socket.on('friend:changed', () => {
      void queryClient.invalidateQueries({ queryKey: FRIENDS_KEY });
    });
    socket.on('mail:received', ({ from }) => {
      void queryClient.invalidateQueries({ queryKey: MAIL_KEY });
      notify.info(t('{name} wrote you a letter', { name: from }));
    });
    socket.on('proposal:received', (proposal) => {
      updateSession({ proposal });
    });
    socket.on('proposal:refused', ({ name }) => {
      notify.info(t('{name} refused', { name }));
    });
    socket.on('mate:changed', () => {
      void queryClient.invalidateQueries({ queryKey: MATES_KEY });
    });
    socket.on('guild:changed', () => {
      void queryClient.invalidateQueries({ queryKey: GUILD_KEY });
    });
    socket.on('gift:received', ({ from, item }) => {
      void queryClient.invalidateQueries({ queryKey: [WARDROBE_ENDPOINTS.WARDROBE] });
      notify.success(t('{name} gave you {item}', { name: from, item }));
    });
    socket.on('chat:message', (chat) => {
      queryClient.setQueryData<TChatLine[]>(CHAT_KEY, (lines) => addChatLine(lines, chat));
    });
    socket.on('profile:changed', (progress) => {
      queryClient.setQueryData<TProfile | null>(
        PROFILE_KEY,
        (profile) => profile && { ...profile, ...progress },
      );
    });
    socket.on('match:started', (match) => {
      updateSession({
        match: toUpdate(match, []),
        loading: match.loading,
        clock: undefined,
        cards: undefined,
      });
    });
    socket.on('match:progress', ({ id, percent }) => {
      const loading = Object.entries({ ...getSession()?.loading, [id]: percent });
      updateSession({
        loading: Object.fromEntries(
          loading.flatMap(([key, value]) => (value === null ? [] : [[key, value]])),
        ),
      });
    });
    socket.on('match:cards', ({ cards, endsIn }) => {
      updateSession({ cards: { cards, endsAt: Date.now() + endsIn } });
    });
    socket.on('match:clock', ({ turn, turnEndsIn, isStopped }) => {
      const now = Date.now();
      updateSession({
        clock: { turn, endsAt: now + turnEndsIn, stoppedAt: isStopped ? now : undefined },
      });
    });
    socket.on('match:events', ({ events, turnEndsIn, isLoading, ...change }) => {
      const before = getSession()?.match;
      const match = followMatch(before, change);
      // Known already, from `session:resume`.
      if (match && match === before) return;
      if (match)
        updateSession({
          match: toUpdate({ ...match, turnEndsIn, isLoading }, unpackEvents(events)),
        });
      else void catchUp();
    });
    socket.connect();
    return () => {
      isActive = false;
      // Nothing else listens to this socket.
      socket.off();
      socket.disconnect();
    };
  }, [queryClient, updateSession]);

  return {
    problem,
    reconnect: () => {
      // A connection that is open but did not answer is closed first.
      socket.disconnect().connect();
    },
  };
};
