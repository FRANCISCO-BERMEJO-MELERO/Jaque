import assert from 'node:assert/strict';
import { test } from 'node:test';
import { valid } from '../src/ui/settings.ts';

test('los ajustes guardados que ya no existen se ignoran', () => {
  // Lo que dejó en el navegador una versión con escenarios.
  const old = { arena: 'selva', tiles: 'propia', camera: 'cine', capture: 'polvo', move: 'salto', level: 3, rated: 'sí', white: 'Fran' };
  assert.deepEqual(valid(old), { move: 'salto', level: 3, white: 'Fran' });
});
