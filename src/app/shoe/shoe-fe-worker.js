/**
 * Web Worker (batch 5c2): solves the pipe shoe's shell FE (shoe-fe.js) off the main thread, one mesh level a message.
 * In: { shoe, level }. Out: { ok: true, result } or { ok: false, error } (a plain sentence).
 */
import { solveShoeFe } from './shoe-fe.js';

self.onmessage = (event) => {
  try {
    const { shoe, level } = event.data;
    self.postMessage({ ok: true, result: solveShoeFe(shoe, { level }) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error?.message ?? error) });
  }
};
