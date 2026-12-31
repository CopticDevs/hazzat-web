// Compare page coordinates with the visible reading area. The renderer still
// owns the dot and its timing. This adapter never seeks or changes notation.
export function pageFollow(score: HTMLElement, suspend: () => void, onOutside: (outside: boolean) => void) {
  const hymn = score.closest('.learn-hymn');
  const toolbar = hymn?.querySelector<HTMLElement>('.learn-header');
  const dock = hymn?.querySelector<HTMLElement>('.learn-dock');
  const laser = score.querySelector<HTMLElement>('.laser');
  let lastMove = -Infinity;
  let tracking = true;
  let outside = false;
  const visual = window.visualViewport;
  // Reveal uses comfortable reading margins. The button uses the actual visible edges.
  function checkVisibility() {
    let next = false;
    if (!tracking && laser && !laser.hidden) {
      const rect = laser.getBoundingClientRect();
      const left = visual?.offsetLeft ?? 0;
      const top = visual?.offsetTop ?? 0;
      const start = Math.max(top, toolbar?.getBoundingClientRect().bottom ?? top);
      const end = Math.min(top + (visual?.height ?? window.innerHeight),
        dock?.getBoundingClientRect().top ?? Infinity);
      next = rect.bottom <= start || rect.top >= end || rect.right <= left ||
        rect.left >= left + (visual?.width ?? window.innerWidth);
    }
    if (outside !== next) {
      outside = next;
      onOutside(next);
    }
  }
  // Safari can paint scrolled content above a sticky toolbar under its status bar.
  function updateToolbar() {
    if (toolbar) toolbar.classList.toggle('learn-pinned', toolbar.getBoundingClientRect().top <= 1);
    checkVisibility();
  }
  updateToolbar();
  window.addEventListener('scroll', updateToolbar, { passive: true });
  window.addEventListener('resize', updateToolbar);
  visual?.addEventListener('resize', checkVisibility);
  visual?.addEventListener('scroll', checkVisibility);
  const resize = new ResizeObserver(checkVisibility);
  for (const el of [score, toolbar, dock, laser]) if (el) resize.observe(el);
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
    update(following: boolean) {
      tracking = following;
      checkVisibility();
    },
    dispose() {
      window.removeEventListener('scroll', updateToolbar);
      window.removeEventListener('resize', updateToolbar);
      visual?.removeEventListener('resize', checkVisibility);
      visual?.removeEventListener('scroll', checkVisibility);
      resize.disconnect();
      toolbar?.classList.remove('learn-pinned');
      for (const name of events) window.removeEventListener(name, manual);
    },
  };
}
