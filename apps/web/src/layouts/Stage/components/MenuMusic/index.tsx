import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { PATH } from '@/constants/path';
import { getMusicVolume } from '@/helpers/settings';
import { useSettings } from '@/hooks/useSettings';
import { getSoundUrl } from '@/services/art/api-services';

const MAIN_THEME = '006_maintheme.mp3';
/** A match has the music of its map. */
const TRACKS: Partial<Record<string, string>> = {
  [PATH.LOGIN]: MAIN_THEME,
  [PATH.LOBBY]: MAIN_THEME,
  [PATH.ROOM]: '016_waitroom.mp3',
  [PATH.SHOP]: '017_shop.mp3',
};

/** The original's music outside a match. It goes on from page to page while it is the same. */
const MenuMusic: React.FC = () => {
  const volume = getMusicVolume(useSettings());
  const isMuted = volume === 0;
  const audioRef = useRef<HTMLAudioElement>(null);
  const track = TRACKS[useLocation().pathname];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track || isMuted) return;
    const play = () => {
      audio.play().catch(() => undefined);
    };
    play();
    // Browsers stay silent until the player has clicked or typed something.
    window.addEventListener('pointerdown', play, { once: true });
    window.addEventListener('keydown', play, { once: true });
    return () => {
      audio.pause();
      window.removeEventListener('pointerdown', play);
      window.removeEventListener('keydown', play);
    };
  }, [track, isMuted]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [track, volume]);

  return track && <audio ref={audioRef} loop src={getSoundUrl(track)} />;
};

export default MenuMusic;
