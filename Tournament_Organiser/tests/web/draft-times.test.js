import assert from 'node:assert/strict';
import test from 'node:test';
import { captureDraftTimes, restoredDraftTimes } from '../../views/web/js/models/draft-times.js';
import { toPayload } from '../../views/web/js/models/tournament-model.js';

test('restoring a draft in another time zone preserves its UTC time', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Shanghai';
    const draft = captureDraftTimes({
      name: 'Open', format: 'round_robin', start_time: '2026-12-04T09:00', end_time: '2026-12-04T10:30',
    }, {});
    assert.equal(draft.start_instant, '2026-12-04T01:00:00.000Z');
    process.env.TZ = 'Europe/London';
    const restored = restoredDraftTimes(draft);
    assert.equal(restored.start_time.local, '2026-12-04T01:00');
    const values = { ...draft, start_time: restored.start_time.local, end_time: restored.end_time.local };
    assert.equal(toPayload(captureDraftTimes(values, restored)).start_time, draft.start_instant);
    values.end_time = '2026-12-04T04:00';
    assert.equal(toPayload(captureDraftTimes(values, restored)).end_time, '2026-12-04T04:00:00.000Z');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('London clock changes reject skipped and ambiguous new local times', async () => {
  const prior = process.env.TZ;
  process.env.TZ = 'Europe/London';
  try {
    const { localTimeIssue } = await import('../../views/web/js/models/local-time.js');
    assert.match(localTimeIssue('2027-03-28T01:30'), /clocks move forward/);
    assert.match(localTimeIssue('2027-10-31T01:30'), /occurs twice/);
    assert.equal(localTimeIssue('2027-10-31T03:30'), '');
  } finally {
    if (prior === undefined) delete process.env.TZ;
    else process.env.TZ = prior;
  }
});
