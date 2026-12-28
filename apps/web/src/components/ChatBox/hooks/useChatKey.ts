import { useEffect, useEffectEvent } from 'react';

/** Enter leads to the chat from anywhere on the screen, unless a window is open over it. */
export const useChatKey = (onEnter: () => void) => {
  const onChatKey = useEffectEvent(onEnter);
  useEffect(() => {
    // `:focus-visible` cannot tell: a button that was clicked gets it with the next key.
    let isTabbing = false;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') isTabbing = true;
      if (event.key !== 'Enter' || event.repeat || document.querySelector(':modal')) return;
      // A field, or a button reached with Tab, keeps its Enter. A button that was clicked does not.
      const { target } = event;
      if (target instanceof Element && target.matches('input, textarea, select')) return;
      if (isTabbing && target !== document.body) return;
      event.preventDefault();
      onChatKey();
    };
    const onPointerDown = () => {
      isTabbing = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);
};
