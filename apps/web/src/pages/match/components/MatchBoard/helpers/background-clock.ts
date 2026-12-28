// Runs in a worker: a hidden tab gets no frames and slow timers, but its workers keep time.
setInterval(() => {
  postMessage(undefined);
}, 50);
