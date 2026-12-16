import assert from 'node:assert/strict';
import test from 'node:test';
import { getSetupStatus } from './api.js';

test('explains how to start the API when the dev proxy returns non-JSON', async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('proxy error', {
    status: 500,
    headers: { 'Content-Type': 'text/plain' },
  });
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await assert.rejects(
    getSetupStatus(),
    /Start the backend with "npm\.cmd run api" and the frontend with "npm\.cmd run dev"/,
  );
});
