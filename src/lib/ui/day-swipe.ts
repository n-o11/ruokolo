// Native vertical scrolling and browser edge gestures take priority.
const interactive = 'a,button,input,textarea,select,summary,dialog,[contenteditable],[role="button"],[role="slider"],[data-no-swipe]';

export function daySwipe(node: HTMLElement, move: (distance: -1 | 1) => void) {
  let start: { x: number; y: number; id: number } | undefined;
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  const cancel = () => { start = undefined; };

  node.addEventListener('touchstart', event => {
    cancel();
    if (event.touches.length !== 1 || !(event.target instanceof Element) ||
        event.target.closest(interactive) || !window.getSelection()?.isCollapsed) return;
    const touch = event.touches[0];
    if (touch.clientX < 24 || touch.clientX > innerWidth - 24) return;
    start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
  }, options);

  window.addEventListener('touchstart', event => { if (event.touches.length > 1) cancel(); }, options);
  window.addEventListener('scroll', cancel, options);
  node.addEventListener('touchcancel', cancel, options);
  node.addEventListener('touchmove', event => {
    if (!start) return;
    const touch = event.touches[0];
    const y = Math.abs(touch.clientY - start.y);
    if (event.touches.length !== 1 || y > 12 && y > Math.abs(touch.clientX - start.x)) cancel();
  }, options);
  node.addEventListener('touchend', event => {
    const origin = start;
    cancel();
    const touch = event.changedTouches[0];
    if (!origin || event.touches.length || touch.identifier !== origin.id ||
        !window.getSelection()?.isCollapsed || document.querySelector('dialog[open]')) return;
    const dx = touch.clientX - origin.x;
    if (Math.abs(dx) < 56 || Math.abs(dx) < 1.5 * Math.abs(touch.clientY - origin.y)) return;
    if (event.cancelable) event.preventDefault();
    move(dx < 0 ? 1 : -1);
  }, { signal: controller.signal, passive: false });
  return { destroy: () => controller.abort() };
}
