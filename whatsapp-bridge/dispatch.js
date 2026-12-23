export function createDispatcher({ isConnected, runBatch, onError }) {
  let dispatching = false;
  let requested = false;

  async function dispatch() {
    if (!isConnected()) return 0;
    if (dispatching) {
      requested = true;
      return 0;
    }

    dispatching = true;
    requested = false;
    try {
      const { sent, more } = await runBatch();
      requested ||= more;
      return sent;
    } finally {
      dispatching = false;
      if (requested) {
        setImmediate(() => {
          if (requested) void dispatch().catch(onError);
        });
      }
    }
  }

  return dispatch;
}
