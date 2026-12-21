// Unit tests for the pure comparison logic. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../extension/src/content/diff.js', import.meta.url), 'utf8');
const sandbox = {};
sandbox.globalThis = sandbox;
runInNewContext(source, sandbox);
const { diffFollowers, looksIncomplete, applyCheck, buildView, parseCount, parseDescriptionCounts, statRowCounts, MAX_EVENTS } = sandbox.FollowTracker.diff;

// Objects from the VM sandbox live in another realm; copy them before deep comparison.
const plain = (value) => JSON.parse(JSON.stringify(value));

const users = (...names) => Object.fromEntries(names.map((name, i) => [String(i + 1), { u: name, n: '' }]));
const pick = (map, ...ids) => Object.fromEntries(ids.map((id) => [id, map[id]]));

test('diffFollowers finds unfollowers and new followers by ID', () => {
  const all = users('anna', 'bob', 'cara', 'dan');
  const { unfollowed, newFollowers } = diffFollowers(pick(all, '1', '2', '3'), pick(all, '2', '3', '4'));
  assert.deepEqual(plain(unfollowed.map((x) => x.u)), ['anna']);
  assert.deepEqual(plain(newFollowers.map((x) => x.u)), ['dan']);
});

test('a username change is not an unfollow', () => {
  const before = { 42: { u: 'old_name', n: '' } };
  const after = { 42: { u: 'new_name', n: '' } };
  const { unfollowed, newFollowers } = diffFollowers(before, after);
  assert.equal(unfollowed.length, 0);
  assert.equal(newFollowers.length, 0);
});

test('first check records a snapshot without events', () => {
  const followers = users('anna', 'bob');
  const { store, unfollowed } = applyCheck({ last: null, events: [] }, { followers, following: {} }, 1000);
  assert.equal(store.last.date, 1000);
  assert.equal(store.last.prevDate, null);
  assert.equal(store.events.length, 0);
  assert.equal(unfollowed.length, 0);
});

test('second check records events and does not mutate the old store', () => {
  const all = users('anna', 'bob', 'cara');
  const first = applyCheck({ last: null, events: [] }, { followers: pick(all, '1', '2'), following: {} }, 1000).store;
  const frozen = JSON.stringify(first);
  const { store } = applyCheck(first, { followers: pick(all, '2', '3'), following: {} }, 2000);

  assert.equal(JSON.stringify(first), frozen);
  assert.equal(store.last.prevDate, 1000);
  assert.deepEqual(plain(store.events.map((e) => [e.type, e.u, e.t])), [['unfollow', 'anna', 2000], ['follow', 'cara', 2000]]);
});

test('history is capped', () => {
  const events = Array.from({ length: MAX_EVENTS }, (_, i) => ({ t: i, type: 'follow', id: String(i), u: `u${i}`, n: '' }));
  const prev = { date: 1, prevDate: null, followers: users('anna'), following: {} };
  const { store } = applyCheck({ last: prev, events }, { followers: {}, following: {} }, 5000);
  assert.equal(store.events.length, MAX_EVENTS);
  assert.equal(store.events.at(-1).u, 'anna');
});

test('looksIncomplete flags large sudden drops only', () => {
  assert.equal(looksIncomplete(1000, 5), false);
  assert.equal(looksIncomplete(1000, 300), false);
  assert.equal(looksIncomplete(1000, 301), true);
  assert.equal(looksIncomplete(10, 20), false); // small accounts: at least 21 needed
  assert.equal(looksIncomplete(10, 21), true);
});

test('buildView derives lists and counts', () => {
  const all = users('anna', 'bob', 'cara', 'dan');
  let { store } = applyCheck({ last: null, events: [] }, { followers: pick(all, '1', '2'), following: pick(all, '2', '3') }, 1000);
  assert.equal(buildView(store).delta, null);

  ({ store } = applyCheck(store, { followers: pick(all, '2', '4'), following: pick(all, '2', '3') }, 2000));
  const view = buildView(store);
  assert.equal(view.followerCount, 2);
  assert.equal(view.followingCount, 2);
  assert.equal(view.delta, 0);
  assert.deepEqual(plain(view.lists.unfollowed.map((x) => x.u)), ['anna']);
  assert.deepEqual(plain(view.lists.newFollowers.map((x) => x.u)), ['dan']);
  assert.deepEqual(plain(view.lists.notFollowingBack.map((x) => x.u)), ['cara']);
  assert.deepEqual(plain(view.lists.fans.map((x) => x.u)), ['dan']);
  assert.deepEqual(plain(view.lists.history.map((x) => x.u)), ['dan', 'anna']);
});

test('buildView returns null before the first check', () => {
  assert.equal(buildView({ last: null, events: [] }), null);
});

test('buildView shows the profile counts when the lists differ from them', () => {
  const all = users('anna', 'bob', 'cara');
  const { store } = applyCheck(
    { last: null, events: [] },
    { followers: pick(all, '1', '2', '3'), following: pick(all, '1') },
    1000,
    { followers: 2, following: 3 },
  );
  const view = buildView(store);
  assert.equal(view.followerCount, 2);
  assert.equal(view.followingCount, 3);
  assert.equal(view.followersLoaded, 3);
  assert.equal(view.followingLoaded, 1);
});

test('buildView falls back to list sizes for snapshots without profile counts', () => {
  const all = users('anna', 'bob');
  const { store } = applyCheck({ last: null, events: [] }, { followers: all, following: {} }, 1000);
  assert.equal(store.last.counts, undefined);
  const view = buildView(store);
  assert.equal(view.followerCount, 2);
  assert.equal(view.followingCount, 0);
});

test('parseCount reads exact counts and rejects rounded ones', () => {
  assert.equal(parseCount('357'), 357);
  assert.equal(parseCount('357 followers'), 357);
  assert.equal(parseCount('1,234 following'), 1234);
  assert.equal(parseCount('1\u00a0234 подписчиков'), 1234);
  assert.equal(parseCount('12.3K followers'), null);
  assert.equal(parseCount('1,2 млн'), null);
  assert.equal(parseCount('followers'), null);
  assert.equal(parseCount(null), null);
});

test('parseDescriptionCounts reads the profile description of the right account', () => {
  const en = '357 Followers, 278 Following, 177 Posts - See Instagram photos and videos from Alyona (@alonchkk)';
  assert.deepEqual(plain(parseDescriptionCounts(en, 'alonchkk')), { followers: 357, following: 278 });
  assert.deepEqual(plain(parseDescriptionCounts(en, 'AlonChkk')), { followers: 357, following: 278 });
  assert.equal(parseDescriptionCounts(en, 'someone_else'), null);
  const ru = '1,234 подписчиков, 278 подписок, 177 публикаций — Смотрите фото и видео от Alyona (@alonchkk)';
  assert.deepEqual(plain(parseDescriptionCounts(ru, 'alonchkk')), { followers: 1234, following: 278 });
  assert.equal(parseDescriptionCounts('12K Followers, 278 Following - (@alonchkk)', 'alonchkk'), null);
  assert.equal(parseDescriptionCounts(null, 'alonchkk'), null);
});

test('statRowCounts reads the profile header stat row', () => {
  assert.deepEqual(plain(statRowCounts(['177 posts', '357 followers', '278 following'])), { followers: 357, following: 278 });
  assert.deepEqual(plain(statRowCounts(['177\nposts', '1,234\nfollowers', '278\nfollowing'])), { followers: 1234, following: 278 });
  assert.equal(statRowCounts(['177 posts', '12.3K followers', '278 following']), null);
  assert.equal(statRowCounts(['Follow', 'Message', 'More']), null);
  assert.equal(statRowCounts(['177 posts', '357 followers']), null);
});
