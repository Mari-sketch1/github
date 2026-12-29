import test from 'node:test';
import assert from 'node:assert/strict';
import { BY_ID, RULES, RULE_REVISION_DAY, SATTVIC_FOOD, SHAOCA, SUBTASKS, TASKS, TRACKING_REVISION_DAY, canonicalLeaves, pinnedRules } from '../src/rules.js';
import { dateKey, dayDistance, isDay, weekStart } from '../src/dates.js';
import { changeSchedule, due, plannedToday, quotaPeriod, scheduleAt, trackingSection } from '../src/schedule.js';
import {
  changeCount, closeDay, editTime, entry, events, initialState, saveEvent,
  markPracticeShaoca, setStatus, shaocaOccurrences, statusOf, writeJournal
} from '../src/model.js';
import { obligations, observations, questProgress, rewards, summarize } from '../src/analytics.js';
import { readBackup, validate } from '../src/backup.js';
import { mergeSnapshots } from '../src/sync.js';

const monday = '2026-03-02';
const sunday = '2026-03-08';
const horizon = '2028-03-01';
const state = () => initialState(monday);
const history = (snapshot, from = monday, to = sunday, ids) => obligations(snapshot, from, to, { today: horizon, ids });

test('preserves 138 source positions, 28 subtasks, all nine groups and the supplied worker numbering', () => {
  assert.equal(RULES.length, 138);
  assert.equal(SUBTASKS.length, 28);
  assert.equal(new Set(RULES.map(rule => rule.group)).size, 9);
  assert.equal(new Set(TASKS.map(task => task.id)).size, 166);
  assert.equal(RULES.filter(task => task.group === 'w').length, 34);
  assert.deepEqual(['w.15', 'w.23', 'w.28'].map(id => BY_ID[id]), [undefined, undefined, undefined]);
  assert.match(BY_ID['yn.1'].sourceText, /ни действием/);
  assert.match(BY_ID['extra.1'].sourceText, /ж\)/);
  assert.ok(RULES.every(task => task.sourceText.length));
});

test('links resolve, do not form cycles and resolve a unique set of canonical leaves', () => {
  const walk = (task, branch = []) => {
    assert.ok(!branch.includes(task.id), [...branch, task.id].join(' -> '));
    for (const id of task.links) {
      assert.ok(BY_ID[id]);
      walk(BY_ID[id], [...branch, task.id]);
    }
    for (const id of task.related) assert.ok(BY_ID[id]);
    if (task.parent) assert.ok(BY_ID[task.parent]);
  };
  TASKS.forEach(task => walk(task));
  assert.deepEqual(canonicalLeaves('p14.14'), ['p16.14']);
  assert.deepEqual(canonicalLeaves('p16.16').filter(id => id === 'sadhana'), ['sadhana']);
});

test('all applicable rules are trackable; explicit exceptions and shared rewards are preserved', () => {
  const snap = state();
  assert.equal(statusOf(snap, monday, 'p16.2'), 'reference');
  assert.equal(setStatus(snap, monday, 'p16.2', 'done', horizon), false);
  assert.deepEqual(TASKS.filter(task => trackingSection(snap, task.id, TRACKING_REVISION_DAY) === null).map(task => task.id), ['p16.2', 'tandava']);
  for (const id of ['p16.8', 'soc.30', 'soc.36', 'p14.11']) {
    assert.ok(!due(snap, id, monday));
    assert.equal(scheduleAt(snap, id, monday).mode, 'event');
    assert.ok(saveEvent(snap, monday, id, { status: 'done', time: '10:00', note: '' }, horizon));
    assert.equal(statusOf(snap, monday, id), 'done');
  }
  assert.equal(rewards(snap, horizon).xp, 0);
  setStatus(snap, monday, 'p16.14', 'done', horizon);
  assert.equal(statusOf(snap, monday, 'p14.14'), 'done');
  assert.equal(setStatus(snap, monday, 'p14.14', 'done', horizon), false);
  assert.equal(rewards(snap, horizon).xp, 5);
  assert.equal(rewards(snap, horizon).ledger.size, 1);
});

test('everyday habits stay together while meal history is separate from the daily food mark', () => {
  const snap = state();
  const day = TRACKING_REVISION_DAY;
  const previous = ['p16.14', 'sadhana', 'asanas', 'p14.9', 'svadhyaya', 'kirtan', 'kaoshiki', 'duties'];
  assert.deepEqual(pinnedRules(previous), [...previous, SATTVIC_FOOD, SHAOCA]);
  assert.deepEqual(pinnedRules(['sadhana']), ['sadhana']);
  for (const id of [SHAOCA, 'p16.1', 'soc.9', 'soc.29', 'soc.36', 'p14.11']) {
    assert.equal(trackingSection(snap, id, day), 'daily');
    assert.equal(scheduleAt(snap, id, day).mode, 'event');
  }
  assert.equal(trackingSection(snap, 'soc.30', day), 'event');
  changeSchedule(snap, SATTVIC_FOOD, { mode: 'event' }, day);
  assert.ok(saveEvent(snap, day, SATTVIC_FOOD, { time: '10:00', status: 'done', note: 'Старая отметка приёма пищи' }, horizon));
  delete snap.settings.schedules[SATTVIC_FOOD];
  assert.equal(trackingSection(snap, SATTVIC_FOOD, day), 'daily');
  assert.equal(statusOf(snap, day, SATTVIC_FOOD), 'empty');
  assert.ok(setStatus(snap, day, SATTVIC_FOOD, 'done', horizon));
  assert.equal(statusOf(snap, day, SATTVIC_FOOD), 'done');
  assert.equal(events(snap, day, SATTVIC_FOOD)[0].note, 'Старая отметка приёма пищи');
});

test('related ethics rules remain separate; unknown required components prevent completion', () => {
  const snap = state();
  setStatus(snap, monday, 'sh.9', 'done', horizon);
  assert.equal(statusOf(snap, monday, 'soc.15'), 'empty');
  setStatus(snap, monday, 'p16.10', 'done', horizon);
  assert.equal(statusOf(snap, monday, 'local.1'), 'partial');
  for (const id of ['p16.11', 'p16.12', 'p16.13']) setStatus(snap, monday, id, 'done', horizon);
  assert.equal(statusOf(snap, monday, 'local.1'), 'done');
  assert.equal(statusOf(snap, monday, 'p16.9'), 'empty');
});

test('four sad­hana moments, manual timing assessment, excess repetitions and correction', () => {
  const snap = state();
  changeSchedule(snap, 'sadhana', { slots: ['06:00', '12:00', '18:00', '21:00'] }, monday);
  for (const [index, time] of ['06:10', '12:05', '18:20', '21:00'].entries()) {
    changeCount(snap, monday, 'sadhana', index + 1, time, horizon);
  }
  assert.equal(entry(snap, monday, 'sadhana').times.length, 4);
  assert.equal(statusOf(snap, monday, 'w.35'), 'done');
  assert.equal(statusOf(snap, monday, 'w.3'), 'empty');
  editTime(snap, monday, 'sadhana', 0, '10:00', horizon);
  assert.equal(entry(snap, monday, 'sadhana').times[0].time, '10:00');
  setStatus(snap, monday, 'w.3', 'partial', horizon);
  assert.equal(statusOf(snap, monday, 'w.3'), 'partial');
  assert.equal(statusOf(snap, monday, 'p16.9'), 'partial');
  changeCount(snap, monday, 'sadhana', 5, '22:30', horizon);
  assert.equal(rewards(snap, horizon).xp, 5);
  changeCount(snap, monday, 'sadhana', 3, '22:30', horizon);
  assert.equal(statusOf(snap, monday, 'sadhana'), 'partial');
  assert.equal(rewards(snap, horizon).xp, 0);
  assert.equal(setStatus(snap, monday, 'asanas', 'done', horizon), false);
  changeCount(snap, monday, 'asanas', 1, '08:00', horizon);
  assert.equal(statusOf(snap, monday, 'asanas'), 'partial');
  changeCount(snap, monday, 'asanas', 2, '17:00', horizon);
  assert.equal(statusOf(snap, monday, 'asanas'), 'done');
});

test('periods handle locale-independent calendar days, Monday start, leap February and schedule versions', () => {
  const snap = state();
  assert.equal(isDay('2027-02-29'), false);
  assert.equal(isDay('2028-02-29'), true);
  assert.equal(dayDistance('2026-03-28', '2026-03-30'), 2);
  assert.equal(weekStart(sunday), monday);
  assert.equal(due(snap, 'p16.15', sunday), true);
  setStatus(snap, monday, 'p16.15', 'done', horizon);
  assert.equal(rewards(snap, horizon).xp, 0);
  changeSchedule(snap, 'p16.15', { mode: 'monthly', monthday: 31 }, '2026-03-09');
  assert.equal(due(snap, 'p16.15', sunday), true);
  assert.equal(due(snap, 'p16.15', '2027-02-28'), true);
  assert.equal(due(snap, 'p16.15', '2028-02-29'), true);
  changeSchedule(snap, 'p16.15', { mode: 'interval', every: 3 }, '2028-03-01');
  assert.equal(due(snap, 'p16.15', '2028-03-04'), true);
  assert.equal(due(snap, 'p16.15', '2028-03-03'), false);
  assert.equal(rewards(snap, horizon).xp, 0);
});

test('weekly quotas count distinct dates once and adjust to a mid-period schedule change', () => {
  const snap = state();
  changeSchedule(snap, 'seminar', { mode: 'quotaWeek', quota: 2 }, monday);
  for (const day of [monday, '2026-03-03', '2026-03-04']) setStatus(snap, day, 'seminar', 'done', horizon);
  assert.equal(rewards(snap, horizon).xp, 10);
  assert.equal(history(snap, monday, sunday, ['seminar']).length, 2);
  changeSchedule(snap, 'seminar', { mode: 'off' }, '2026-03-03');
  assert.deepEqual(quotaPeriod(snap, 'seminar', monday), { from: monday, to: monday, expected: 1 });
  assert.equal(statusOf(snap, '2026-03-03', 'seminar'), 'off');
  assert.equal(rewards(snap, horizon).xp, 5);
});

test('completeness, adherence and plan progress have distinct denominators', () => {
  const snap = state();
  for (const [index, mark] of ['done', 'partial', 'missed', 'na'].entries()) {
    setStatus(snap, '2026-03-0' + (index + 2), 'p16.14', mark, horizon);
  }
  const totals = summarize(history(snap, monday, '2026-03-06', ['p16.14']));
  assert.deepEqual([totals.plan, totals.marked, totals.observed, totals.empty], [5, 4, 3, 1]);
  assert.deepEqual([totals.completeness, totals.compliance, totals.progress], [80, 33, 25]);
  assert.equal(summarize([]).compliance, null);
});

test('situations support separate occurrences, absence and no plan denominator', () => {
  const snap = state();
  const record = (status, time) => saveEvent(snap, monday, 'soc.1', { status, time, note: '' }, horizon);
  record('na', '08:00');
  record('done', '10:00');
  record('missed', '12:30');
  assert.equal(record('na', '18:15'), false);
  assert.equal(snap.logs[monday].situations['soc.1'].length, 2);
  assert.deepEqual(observations(snap, monday, sunday).event, { done: 1, partial: 0, missed: 1, na: 0 });
  assert.equal(history(snap, monday, sunday, ['soc.1']).length, 0);
  assert.equal(rewards(snap, horizon).xp, 0);
});

test('maunavrata can be marked directly and previously saved minutes stay intact', () => {
  const today = dateKey();
  const snap = initialState(today);
  changeCount(snap, today, 'p14.9', 18);
  snap.timer = { day: today, started: null, seconds: 900 };
  const reopened = readBackup(JSON.stringify(snap));
  assert.equal(entry(reopened, today, 'p14.9').count, 18);
  assert.equal(statusOf(reopened, today, 'p14.9'), 'partial');
  assert.ok(setStatus(reopened, today, 'p14.9', 'done'));
  assert.equal(entry(reopened, today, 'p14.9').count, 30);
  assert.equal(rewards(reopened).xp, 5);
  assert.ok(setStatus(reopened, today, 'p14.9', 'empty'));
  assert.equal(rewards(reopened).xp, 0);
});

test('completion requires content; pauses are skipped; quest and weekly overview use unique keys', () => {
  const snap = state();
  assert.equal(closeDay(snap, monday, true, sunday), false);
  assert.equal(writeJournal(snap, '2026-03-09', 'Будущее', sunday), false);
  for (const key of [monday, '2026-03-03', '2026-03-05', '2026-03-06', '2026-03-07']) {
    setStatus(snap, key, 'sh.5', 'missed', sunday);
    assert.ok(closeDay(snap, key, true, sunday));
  }
  snap.pauses['2026-03-04'] = true;
  snap.reviews[monday] = 'Выбрала цель на неделю';
  assert.equal(questProgress(snap, monday, sunday).complete, true);
  assert.equal(rewards(snap, sunday).current, 5);
  assert.equal(rewards(snap, sunday).xp, 100);
  assert.equal(rewards(snap, sunday).level, 2);
  closeDay(snap, monday, false, sunday);
  assert.equal(rewards(snap, sunday).xp, 60);
  assert.equal(rewards(snap, sunday).best, 4);
});

test('backup validates details, migrates v1, and rejects broken dates and malicious field names', () => {
  const old = {
    version: 1, created: monday, settings: { schedules: {}, reminders: {} }, spiritualDates: {},
    logs: { [monday]: { closed: true, note: 'Дневник', entries: { 'soc.1': { status: 'done', count: 1 } } } }
  };
  const migrated = readBackup(JSON.stringify(old));
  assert.equal(migrated.version, 2);
  assert.ok(migrated.logs[monday].situations['soc.1'][0].legacyTime);
  assert.ok(validate(migrated));
  assert.throws(() => readBackup(JSON.stringify({ ...state(), created: '2027-02-31' })));
  assert.throws(() => readBackup(JSON.stringify({ ...state(), reviews: { wrong: 'текст' } })));
  assert.throws(() => readBackup(JSON.stringify({ ...state(), settings: { ...state().settings, schedules: { constructor: [] } } })));
  assert.equal(scheduleAt(migrated, 'p16.15', sunday).days[0], 6);
});

test('three-way sync combines independent edits and reports competing diary text', () => {
  const base = state();
  const left = structuredClone(base);
  const right = structuredClone(base);
  writeJournal(left, monday, 'Запись с телефона', horizon);
  writeJournal(right, sunday, 'Запись с компьютера', horizon);
  const valid = mergeSnapshots(base, left, right);
  assert.equal(valid.conflicts.length, 0);
  assert.equal(valid.merged.logs[monday].note, 'Запись с телефона');
  assert.equal(valid.merged.logs[sunday].note, 'Запись с компьютера');
  writeJournal(right, monday, 'Правка с компьютера', horizon);
  assert.equal(mergeSnapshots(base, left, right).conflicts.length, 1);
});

test('Вьяпака шауча tracks each practice, meal and sleep independently', () => {
  const day = RULE_REVISION_DAY;
  const snap = initialState(day);
  changeCount(snap, day, 'sadhana', 1, '06:00', horizon);
  changeCount(snap, day, 'sadhana', 2, '12:00', horizon);
  changeCount(snap, day, 'asanas', 1, '07:00', horizon);
  assert.equal(shaocaOccurrences(snap, day).length, 3);
  assert.equal(statusOf(snap, day, SHAOCA), 'empty');
  assert.equal(markPracticeShaoca(snap, day, 'sadhana', 0, 'done', horizon), true);
  assert.equal(markPracticeShaoca(snap, day, 'sadhana', 2, 'done', horizon), false);
  assert.equal(statusOf(snap, day, SHAOCA), 'partial');
  assert.equal(saveEvent(snap, day, SHAOCA, { occasion: 'sadhana', status: 'done', time: '06:00', note: '' }, horizon), false);
  for (const [occasion, status, time] of [['meal', 'done', '08:00'], ['meal', 'empty', '13:00'], ['sleep', 'na', '22:10']]) {
    assert.equal(saveEvent(snap, day, SHAOCA, { occasion, status, time, note: '' }, horizon), true);
  }
  assert.deepEqual(observations(snap, day, day).shaoca, { done: 2, partial: 0, missed: 0, na: 1, empty: 3 });
  assert.equal(observations(snap, day, day).event.done, 2);
  assert.equal(rewards(snap, horizon).xp, 0);
  assert.equal(validate(snap), true);
  changeCount(snap, day, 'sadhana', 0, '12:00', horizon);
  assert.deepEqual(observations(snap, day, day).shaoca, { done: 1, partial: 0, missed: 0, na: 1, empty: 2 });
});
test('session rules no longer add daily quotas; retired Tandava keeps verified history', () => {
  const snap = initialState('2026-12-25');
  setStatus(snap, '2026-12-26', 'tandava', 'done', horizon);
  setStatus(snap, '2026-12-26', SHAOCA, 'done', horizon);
  for (const id of ['p16.1', SHAOCA, 'p16.6', 'soc.9', 'soc.23', 'soc.29']) {
    assert.equal(scheduleAt(snap, id, '2026-12-26').mode, 'daily');
    assert.equal(scheduleAt(snap, id, RULE_REVISION_DAY).mode, 'event');
    assert.equal(due(snap, id, RULE_REVISION_DAY), false);
  }
  assert.equal(scheduleAt(snap, 'tandava', RULE_REVISION_DAY).mode, 'off');
  assert.equal(setStatus(snap, RULE_REVISION_DAY, 'tandava', 'done', horizon), false);
  assert.equal(plannedToday(snap, RULE_REVISION_DAY).some(task => task.id === 'tandava'), false);
  assert.equal(rewards(snap, horizon).xp, 10);
  assert.equal(validate(snap), true);
});
test('sync merges independent occasions from both devices on the same day', () => {
  const day = RULE_REVISION_DAY;
  const base = initialState(day);
  const local = structuredClone(base);
  const remote = structuredClone(base);
  for (const [copy, time] of [[local, '07:00'], [remote, '12:30']]) {
    saveEvent(copy, day, SHAOCA, { occasion: 'meal', status: 'done', time, note: '' }, horizon);
  }
  const combined = mergeSnapshots(base, local, remote);
  assert.deepEqual(combined.conflicts, []);
  assert.equal(shaocaOccurrences(combined.merged, day).length, 2);
  assert.equal(validate(combined.merged), true);
});
