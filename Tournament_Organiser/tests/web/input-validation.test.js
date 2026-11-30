import test from 'node:test';
import assert from 'node:assert/strict';
import { accountErrors, controlError } from '../../views/web/js/views/input-validation.js';

test('account validation accepts registered formats and reports both invalid fields', () => {
  assert.deepEqual(accountErrors(' Lin_2026 ', 'pass word'), {});
  const errors = accountErrors('小林@example.com', '123');
  assert.match(errors.username, /English letters/);
  assert.match(errors.password, /8–128/);
  assert.ok(accountErrors('ab', 'x'.repeat(128)).username);
  assert.ok(accountErrors('valid_user', 'x'.repeat(129)).password);
});

test('field checks reject whitespace-only names and invalid scores while accepting zero', () => {
  const control = (value, options = {}) => ({
    value, disabled: false, required: true, type: 'text', name: '', maxLength: 80, validity: {},
    getAttribute: () => 'Player name', ...options,
  });
  assert.match(controlError(control('   ')), /Enter player name/);
  assert.equal(controlError(control('林一')), '');
  assert.equal(controlError(control('        ', { type: 'password' })), '');
  for (const value of ['0', '9999']) assert.equal(controlError(control(value, { type: 'number' })), '');
  for (const value of ['-1', '0.5', '10000', '1e2']) {
    assert.match(controlError(control(value, { type: 'number' })), /whole number from 0 to 9999/);
  }
  assert.equal(controlError(control('', { disabled: true })), '');
});
