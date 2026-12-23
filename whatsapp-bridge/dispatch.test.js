import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { test } from 'node:test';
import { createDispatcher } from './dispatch.js';

test('continúa en otro turno tras completar un lote, hasta vaciar la cola', async () => {
  const batches = [{ sent: 20, more: true }, { sent: 3, more: false }];
  const dispatch = createDispatcher({
    isConnected: () => true,
    runBatch: async () => batches.shift(),
    onError: assert.fail,
  });

  assert.equal(await dispatch(), 20);
  await nextTurn();
  assert.deepEqual(batches, []);
});

test('conserva un aviso recibido mientras ya se procesa la cola', async () => {
  let finishFirstBatch;
  const firstBatch = new Promise((resolve) => { finishFirstBatch = resolve; });
  let runs = 0;
  const dispatch = createDispatcher({
    isConnected: () => true,
    runBatch: async () => ++runs === 1 ? firstBatch : { sent: 1, more: false },
    onError: assert.fail,
  });

  const firstDispatch = dispatch();
  assert.equal(await dispatch(), 0);
  assert.equal(runs, 1);
  finishFirstBatch({ sent: 0, more: false });
  assert.equal(await firstDispatch, 0);
  await nextTurn();
  assert.equal(runs, 2);
});

test('omite la cola desconectada y permite reintentar tras un error transitorio', async () => {
  let connected = false;
  let runs = 0;
  const dispatch = createDispatcher({
    isConnected: () => connected,
    runBatch: async () => {
      if (++runs === 1) throw new Error('Base de datos no disponible');
      return { sent: 1, more: false };
    },
    onError: assert.fail,
  });

  assert.equal(await dispatch(), 0);
  assert.equal(runs, 0);
  connected = true;
  await assert.rejects(dispatch(), /Base de datos no disponible/);
  assert.equal(await dispatch(), 1);
});
