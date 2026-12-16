// Loading Plana is done in small pieces so the page keeps answering taps and scrolls while she arrives.
// yieldMain() hands the main thread back to the browser (it runs waiting taps first); pacer() does that only once a piece of work has run for a little while.
export const yieldMain = () => (globalThis.scheduler && typeof globalThis.scheduler.yield === 'function' ? globalThis.scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0)));

export const inputWaiting = () => {
  try { return !!(navigator.scheduling && navigator.scheduling.isInputPending && navigator.scheduling.isInputPending()); } catch (_) { return false; }
};

export function pacer(slice = 10) {
  let from = performance.now();
  return async () => {
    if (performance.now() - from < slice && !inputWaiting()) return;
    await yieldMain();
    from = performance.now();
  };
}
