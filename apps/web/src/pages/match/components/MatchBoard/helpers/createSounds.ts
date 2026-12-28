import { WEAPONS } from '@taan/game';

import { watchLoading } from '@/pages/match/components/MatchBoard/helpers/watch-loading';
import { getSounds, getSoundUrl } from '@/services/art/api-services';

/** Silent when the sounds are missing, or the browser does not let the page play them. */
export const createSounds = async (
  mapId: string,
  usedIds: string[],
  onProgress: (share: number) => void,
) => {
  const weaponIds = WEAPONS.map(({ id }) => id);
  const sounds = await getSounds().catch(() => undefined);
  const track = sounds?.music.find((file) => file.includes(mapId)) ?? sounds?.music[0];
  const music = track ? new Audio(getSoundUrl(track)) : undefined;
  if (music) {
    music.loop = true;
  }

  let isMuted = true;
  let isCatchingUp = false;
  const start = (audio: HTMLAudioElement) => {
    audio.play().catch(() => undefined);
  };

  // Decoded ahead: a shot that is loaded only when it is fired is heard too late.
  const context = new AudioContext();
  const gain = context.createGain();
  gain.connect(context.destination);
  const buffers = new Map<string, AudioBuffer>();
  const load = async (name: string, file: string) => {
    const response = await fetch(getSoundUrl(file));
    buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()));
  };
  const loads = Object.entries(sounds?.effects ?? {}).flatMap(([name, file]) => {
    const isOfOther = weaponIds.some((id) => name.startsWith(`${id}-`) && !usedIds.includes(id));
    return file && !isOfOther ? [load(name, file)] : [];
  });
  watchLoading(loads, onProgress);
  const startBuffer = (name: string, isLooping = false) => {
    const buffer = buffers.get(name);
    if (!buffer || isMuted || isCatchingUp) return undefined;
    if (context.state !== 'running') {
      // Until the browser allows it, nothing may pile up to be heard all at once.
      context.resume().catch(() => undefined);
      return undefined;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = isLooping;
    source.connect(gain);
    source.start();
    return source;
  };

  const loops = new Map<string, AudioBufferSourceNode>();
  const stopLoop = (name: string) => {
    loops.get(name)?.stop();
    loops.delete(name);
  };
  return {
    /** Once every effect is there, or has failed. */
    loaded: Promise.allSettled(loads),
    /** Returns how to stop it early. */
    play: (name: string) => {
      const source = startBuffer(name);
      return () => {
        source?.stop();
      };
    },
    /** No effect starts meanwhile: all that was missed would be heard at once. */
    setCatchingUp: (next: boolean) => {
      isCatchingUp = next;
    },
    /** Goes on for as long as `isOn` is. */
    loop: (name: string, isOn: boolean) => {
      if (!isOn || isMuted) {
        stopLoop(name);
        return;
      }
      if (loops.has(name)) return;
      const source = startBuffer(name, true);
      if (source) loops.set(name, source);
    },
    /** The match is over: other music, once. */
    finish: (hasWon: boolean) => {
      const next = sounds?.music.find((file) => file.includes(hasWon ? '_win' : '_lose'));
      if (!music || !next) return;
      music.src = getSoundUrl(next);
      music.loop = false;
      if (music.volume > 0) start(music);
    },
    /** Each from 0, silent, to 1. */
    setVolumes: (volumes: { music: number; sound: number }) => {
      isMuted = volumes.sound === 0;
      gain.gain.value = volumes.sound;
      if (!isMuted) context.resume().catch(() => undefined);
      if (!music) return;
      music.volume = volumes.music;
      if (volumes.music === 0) music.pause();
      // One that has played to its end does not start over.
      else if (music.paused && !music.ended) start(music);
    },
    destroy: () => {
      music?.pause();
      context.close().catch(() => undefined);
    },
  };
};

export type TSounds = Awaited<ReturnType<typeof createSounds>>;
