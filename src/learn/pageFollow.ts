// Compare page coordinates with the visible reading area. The renderer still
// owns the dot and its timing. This adapter never seeks or changes notation.
export function pageFollow(score: HTMLElement, suspend: () => void) {
  const toolbar = document.querySelector<HTMLElement>('.reader-tools');
  const dock = score.closest('.learn-hymn')?.querySelector<HTMLElement>('.learn-dock');
  const laser = score.querySelector<HTMLElement>('.laser');
  let lastMove = -Infinity;
  // Safari can paint scrolled content above a sticky toolbar under its status bar.
  function updateToolbar() {
    if (toolbar) toolbar.classList.toggle('learn-pinned', toolbar.getBoundingClientRect().top <= 1);
  }
  updateToolbar();
  window.addEventListener('scroll', updateToolbar, { passive: true });
  function reveal(immediate: boolean) {
    if (!laser || laser.hidden) return;
    const y = laser.getBoundingClientRect().top;
    const top = Math.max(0, toolbar?.getBoundingClientRect().bottom ?? 0) + 24;
    const bottom = (dock?.getBoundingClientRect().top ?? window.innerHeight) - 28;
    if (bottom <= top || (y >= top && y <= bottom)) return;
    // Let a smooth scroll settle instead of restarting it on every media frame.
    if (!immediate && performance.now() - lastMove < 550) return;
    lastMove = performance.now();
    window.scrollBy({
      top: y - top - (bottom - top) * 0.35,
      behavior:
        immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? ('instant' as ScrollBehavior)
          : 'smooth',
    });
  }
  function manual(event: Event) {
    if (
      event.target instanceof Element &&
      event.target.closest('.learn-dock, dialog, .modal, .dropdown-menu')
    )
      return;
    if (event instanceof KeyboardEvent) {
      if (
        !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key) ||
        (event.target instanceof Element && event.target.closest('input,button,select'))
      )
        return;
    }
    suspend();
  }
  const events = ['wheel', 'touchmove', 'keydown'];
  for (const name of events) window.addEventListener(name, manual, { passive: true });
  return {
    reveal,
    dispose() {
      window.removeEventListener('scroll', updateToolbar);
      toolbar?.classList.remove('learn-pinned');
      for (const name of events) window.removeEventListener(name, manual);
    },
  };
}
