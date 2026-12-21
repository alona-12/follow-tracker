// Pure functions: comparing snapshots and building the view model.
// No browser APIs here, so this file is unit-tested in Node (see test/).
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});

  /** Max number of history events kept in storage. */
  const MAX_EVENTS = 2000;

  /**
   * @typedef {{ u: string, n: string }} UserInfo  username and full name
   * @typedef {Record<string, UserInfo>} UserMap  keyed by stable Instagram user ID
   * @typedef {{ followers: number, following: number }} Counts  the counts Instagram shows on the profile
   * @typedef {{ date: number, prevDate: number|null, followers: UserMap, following: UserMap, counts?: Counts }} Snapshot
   * @typedef {{ t: number, type: 'follow'|'unfollow', id: string, u: string, n: string }} HistoryEvent
   * @typedef {{ last: Snapshot|null, events: HistoryEvent[] }} Store
   */

  const byUsername = (a, b) => (a.u || '').localeCompare(b.u || '');
  const toList = (ids, map) => ids.map((id) => ({ id, ...map[id] })).sort(byUsername);
  const missingFrom = (map, other) => Object.keys(map).filter((id) => !(id in other));

  /** Who left and who joined between two follower maps. */
  function diffFollowers(prevFollowers, followers) {
    return {
      unfollowed: toList(missingFrom(prevFollowers, followers), prevFollowers),
      newFollowers: toList(missingFrom(followers, prevFollowers), followers),
    };
  }

  /**
   * A large drop at once usually means Instagram returned an incomplete list,
   * not that many people unfollowed. Such results need user confirmation.
   */
  function looksIncomplete(prevCount, unfollowedCount) {
    return unfollowedCount > Math.max(20, prevCount * 0.3);
  }

  /**
   * Returns a new store with the check applied. Does not mutate `store`.
   * @param {Store} store
   * @param {{ followers: UserMap, following: UserMap }} lists
   * @param {number} now
   * @param {Counts|null} [counts] profile counts; the lists Instagram returns can differ from them
   */
  function applyCheck(store, { followers, following }, now, counts = null) {
    const prev = store.last;
    const { unfollowed, newFollowers } = prev
      ? diffFollowers(prev.followers, followers)
      : { unfollowed: [], newFollowers: [] };

    const toEvent = (type) => (x) => ({ t: now, type, id: x.id, u: x.u, n: x.n || '' });
    const events = [
      ...store.events,
      ...unfollowed.map(toEvent('unfollow')),
      ...newFollowers.map(toEvent('follow')),
    ].slice(-MAX_EVENTS);

    return {
      store: {
        last: { date: now, prevDate: prev ? prev.date : null, followers, following, ...(counts ? { counts } : {}) },
        events,
      },
      unfollowed,
      newFollowers,
      prevCount: prev ? Object.keys(prev.followers).length : 0,
    };
  }

  /**
   * Exact number from a count Instagram shows, such as "357", "1,234 followers" or "1 234".
   * Null for rounded counts ("12.3K", "1,2 млн") and for anything else.
   * @param {string|null|undefined} text
   */
  function parseCount(text) {
    const match = String(text ?? '').trim().match(/^(\d[\d\s.,\u00a0\u202f]*)(.*)$/s);
    if (!match) return null;
    const rest = match[2].trim();
    if (/^([KkMmBb](?![a-z])|тыс|млн|млрд)/.test(rest)) return null;
    const n = Number(match[1].replace(/\D/g, ''));
    return Number.isSafeInteger(n) ? n : null;
  }

  /**
   * Follower and following counts from a profile page description, such as
   * "357 Followers, 278 Following, 177 Posts - See Instagram photos and videos from Alyona (@alonchkk)".
   * Instagram localizes the words but keeps the order. Null unless it names `username`
   * and both counts are exact.
   * @param {string|null|undefined} text
   * @param {string} username
   */
  function parseDescriptionCounts(text, username) {
    const s = String(text ?? '');
    if (!s.toLowerCase().includes(`@${String(username).toLowerCase()})`)) return null;
    const [followers, following] = s.split(/\s[-–—]\s/)[0].split(/,\s+/).map(parseCount);
    return followers != null && following != null ? { followers, following } : null;
  }

  /**
   * Follower and following counts from the profile header's stat row,
   * such as ["177 posts", "357 followers", "278 following"]. Null unless all three are exact counts.
   * @param {string[]} texts
   */
  function statRowCounts(texts) {
    if (texts.length !== 3) return null;
    const [posts, followers, following] = texts.map((x) => parseCount(String(x ?? '').replace(/\s+/g, ' ')));
    return posts != null && followers != null && following != null ? { followers, following } : null;
  }

  /** Everything the panel shows, derived from the stored data. */
  function buildView(store) {
    const last = store.last;
    if (!last) return null;
    const { followers, following } = last;
    const latest = store.events.filter((e) => e.t === last.date);
    const asItem = (e) => ({ id: e.id, ...(followers[e.id] ?? { u: e.u, n: e.n }) });

    const unfollowed = latest.filter((e) => e.type === 'unfollow')
      .map((e) => ({ id: e.id, u: e.u, n: e.n })).sort(byUsername);
    const newFollowers = latest.filter((e) => e.type === 'follow').map(asItem).sort(byUsername);

    return {
      date: last.date,
      prevDate: last.prevDate,
      // Prefer the profile counts so the panel matches what Instagram shows.
      followerCount: last.counts?.followers ?? Object.keys(followers).length,
      followingCount: last.counts?.following ?? Object.keys(following).length,
      followersLoaded: Object.keys(followers).length,
      followingLoaded: Object.keys(following).length,
      delta: last.prevDate ? newFollowers.length - unfollowed.length : null,
      lists: {
        unfollowed,
        newFollowers,
        notFollowingBack: toList(missingFrom(following, followers), following),
        fans: toList(missingFrom(followers, following), followers),
        history: store.events.slice().reverse().map((e) => ({ ...e })),
      },
    };
  }

  FT.diff = { diffFollowers, looksIncomplete, applyCheck, buildView, parseCount, parseDescriptionCounts, statRowCounts, MAX_EVENTS };
})();
