/* eslint-disable @typescript-eslint/no-require-imports -- standalone Node preload/CLI */
// Loaded before Next and inherited by its workers. No remote socket may be opened.
const net = require('node:net');
const original = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const value = Array.isArray(args[0]) ? args[0][0] : args[0];
  const options = value && typeof value === 'object' ? value : {};
  const host = options.host || (typeof args[1] === 'string' ? args[1] : 'localhost');
  const pipePath = typeof value === 'string' ? value : options.path;
  const pipe = typeof pipePath === 'string' && (pipePath.startsWith('\\\\.\\pipe\\') || /^[A-Za-z]:[\\/]/.test(pipePath) || pipePath.startsWith('/'));
  if (pipePath && !pipe) throw new Error('OFFLINE_EGRESS_DENIED');
  if (!pipe && !['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('OFFLINE_EGRESS_DENIED');
  }
  return original.apply(this, args);
};
const originalFetch = globalThis.fetch;
globalThis.fetch = function (input, options) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return Promise.reject(new Error('OFFLINE_EGRESS_DENIED'));
  return originalFetch(input, options);
};
process.env.PRICEAI_OFFLINE_GUARD = '1';
Object.defineProperty(globalThis, '__priceaiOfflineNetworkGuard', { value: true });
require('node:dgram').createSocket = () => { throw new Error('OFFLINE_EGRESS_DENIED'); };
