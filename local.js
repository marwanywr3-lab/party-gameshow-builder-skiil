// Transport for same-browser testing and LAN-free demos.
// Works between tabs of the same origin via BroadcastChannel. No server needed.

export function createLocalTransport(code) {
  const channel = new BroadcastChannel(`gameshow:${code}`);
  const handlers = new Set();

  channel.onmessage = (event) => {
    for (const handler of handlers) handler(event.data);
  };

  return {
    send(message) {
      channel.postMessage(message);
    },
    onMessage(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    close() {
      handlers.clear();
      channel.close();
    },
  };
}
