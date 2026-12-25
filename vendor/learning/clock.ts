/** Own only the rendering loop. Playback and the transport belong to the host. */
export function observeMedia(media: HTMLMediaElement, draw: (ms: number) => void) {
  const win = media.ownerDocument.defaultView!;
  let handle: number | undefined;
  let disposed = false;
  function refresh() {
    if (disposed) return;
    if (handle !== undefined) win.cancelAnimationFrame(handle);
    handle = undefined;
    draw(media.currentTime * 1000);
    if (!disposed && !media.paused && !media.ended) handle = win.requestAnimationFrame(refresh);
  }
  const events = ['play','playing','pause','timeupdate','seeking','seeked','ratechange',
    'loadedmetadata','ended','emptied'];
  for (const e of events) media.addEventListener(e, refresh);
  win.addEventListener('pageshow', refresh);
  media.ownerDocument.addEventListener('visibilitychange', refresh);
  refresh();
  return {
    refresh,
    dispose() {
      disposed = true;
      if (handle !== undefined) win.cancelAnimationFrame(handle);
      for (const e of events) media.removeEventListener(e, refresh);
      win.removeEventListener('pageshow', refresh);
      media.ownerDocument.removeEventListener('visibilitychange', refresh);
    }
  };
}

/**
 * On iPhone, loadedmetadata does not guarantee that a paused seek will take.
 * Preview the requested position until playing, then return to the media clock.
 * Reuse one transport per audio element across view changes.
 */
export function createTransport(media: HTMLMediaElement) {
  let pending: number | undefined;
  const listeners = new Set<() => void>();
  function commit() {
    if (pending === undefined || media.paused) return;
    const target = pending;
    pending = undefined;
    media.currentTime = target / 1000;
    for (const notify of listeners) notify();
  }
  media.addEventListener('playing',commit);
  return {
    media,
    get positionMs() { return pending ?? media.currentTime * 1000; },
    seek(ms: number) {
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError('Invalid seek');
      pending = ms;
      if (!media.paused && media.readyState >= 3) commit();
      else for (const notify of listeners) notify();
    },
    play() { return media.play(); },
    pause() { media.pause(); },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispose() {
      media.removeEventListener('playing',commit);
      listeners.clear();
    }
  };
}
export type Transport = ReturnType<typeof createTransport>;
