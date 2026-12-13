(function (host) {
  'use strict';
  const LA = host.LA = host.LA || {};

  function validEndpoint(endpoint) {
    try {
      const url = new URL(endpoint);
      if (url.username || url.password || url.hash) return false;
      return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
    } catch { return false; }
  }

  async function sendBatch(endpoint, headers, events) {
    if (!validEndpoint(endpoint) || !Array.isArray(events) || !events.length) return null;
    const response = await host.fetch(endpoint, { method: 'POST', redirect: 'error',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ events, receipts: true }) });
    if (!response.ok) return null;
    const result = await response.json();
    if (Array.isArray(result.receipts)) {
      if (result.receipts.length !== events.length || result.receipts.some(status => !['accepted', 'duplicate', 'rejected'].includes(status))) return null;
      return result.receipts;
    }
    if (result.rejected === 0 && Number.isInteger(result.accepted) && result.accepted >= 0 &&
        Number.isInteger(result.duplicate) && result.duplicate >= 0 && result.accepted + result.duplicate === events.length) {
      return events.map(() => 'accepted');
    }
    return null;
  }

  LA.transportWeb = { validEndpoint, sendBatch };
})(globalThis);
