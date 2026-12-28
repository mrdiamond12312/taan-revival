const SHOWN_FOR = 3000;

let layer: HTMLElement | undefined;

const getLayer = (): HTMLElement => {
  if (layer) return layer;
  layer = document.createElement('div');
  layer.popover = 'manual';
  layer.role = 'status';
  layer.className =
    'pointer-events-none top-2 h-auto w-full origin-top scale-[max(var(--ui-scale),0.8)] overflow-visible bg-transparent';
  document.body.append(layer);
  return layer;
};

const show = (sign: string, color: string) => (text: string) => {
  const box = getLayer();
  // Again for each notice: only the newest popover is above a window opened with `showModal`.
  box.hidePopover();
  box.showPopover();

  const mark = document.createElement('span');
  mark.className = `mr-2 font-bold ${color}`;
  mark.ariaHidden = 'true';
  mark.textContent = sign;
  const notice = document.createElement('p');
  notice.className = 'notice pointer-events-auto mx-auto mb-1 w-fit max-w-[600px]';
  notice.append(mark, text);
  box.append(notice);

  notice.animate({ opacity: [0, 1], translate: ['0 -8px', '0 0'] }, 200);
  const leaving = notice.animate({ opacity: [1, 0] }, { delay: SHOWN_FOR, duration: 300 });
  leaving.onfinish = () => {
    notice.remove();
  };
  notice.onpointerenter = () => {
    leaving.pause();
  };
  notice.onpointerleave = () => {
    leaving.play();
  };
};

/** Short notices at the top of the screen, in the colours of the original's fonts (`default.xml`). */
export const notify = {
  success: show('✓', 'text-[#52ff23]'),
  error: show('✕', 'text-[#ff2c2c]'),
  info: show('!', 'text-[#ffc872]'),
};
