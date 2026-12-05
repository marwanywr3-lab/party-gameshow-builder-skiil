// Transport backed by Supabase Realtime Broadcast.
// Uses only the public (anon / publishable) key. Never put a secret key in the browser.
// Broadcast sends ephemeral messages: no database table is needed for the game itself.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const EVENT = 'msg';

export async function createSupabaseTransport({ url, anonKey, code }) {
  if (!url || !anonKey) {
    throw new Error('Missing Supabase URL or key. Run scripts/write-config.mjs after creating .env');
  }

  const client = createClient(url, anonKey);
  const channel = client.channel(`gameshow:${code}`, {
    config: { broadcast: { self: false, ack: false } },
  });

  const handlers = new Set();
  channel.on('broadcast', { event: EVENT }, ({ payload }) => {
    for (const handler of handlers) handler(payload);
  });

  await new Promise((resolve, reject) => {
    channel.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') resolve();
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        reject(err ?? new Error(`Realtime ${status}`));
      }
    });
  });

  return {
    send(message) {
      return channel.send({ type: 'broadcast', event: EVENT, payload: message });
    },
    onMessage(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    async close() {
      handlers.clear();
      await client.removeChannel(channel);
    },
  };
}
