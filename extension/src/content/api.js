// Client for the endpoints the Instagram web app itself uses.
// Requests run in the page's origin with the user's existing session cookies.
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});

  // Public app ID sent by the instagram.com web client in the X-IG-App-ID header.
  const WEB_APP_ID = '936619743392459';
  // Accounts asked for per request, largest first. Fewer requests means fewer pauses.
  // Instagram may return fewer than asked, which is fine: paging follows next_max_id.
  // If it rejects a size outright, the next smaller one is tried.
  const PAGE_SIZES = [200, 100, 50];
  // Pauses keep the request rate close to a person scrolling the list.
  const PAGE_DELAY_MS = [1500, 3500];
  const LONG_PAUSE_EVERY = 10;
  const LONG_PAUSE_MS = [12000, 20000];
  const RETRY_WAITS_S = [60, 120, 180];

  class RateLimitError extends Error {
    constructor() {
      super('rate-limited');
      this.name = 'RateLimitError';
    }
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const randomBetween = ([min, max]) => min + Math.random() * (max - min);

  /** Stable numeric ID of the logged-in user, or null if logged out. */
  function currentUserId() {
    return document.cookie.match(/(?:^|;\s*)ds_user_id=(\d+)/)?.[1] ?? null;
  }

  async function request(path, params = {}) {
    const url = new URL(path, location.origin);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'X-IG-App-ID': WEB_APP_ID, 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  /** Retries with long waits; Instagram answers 401/429 or HTML when throttling. */
  async function requestWithRetry(path, params, isValid, onWait) {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await request(path, params);
        if (isValid(data)) return data;
      } catch {
        // Network error, non-2xx status or non-JSON body: treat as throttling.
      }
      if (attempt >= RETRY_WAITS_S.length) throw new RateLimitError();
      for (let left = RETRY_WAITS_S[attempt]; left > 0; left--) {
        onWait?.({ secondsLeft: left, attempt: attempt + 2, attempts: RETRY_WAITS_S.length + 1 });
        await sleep(1000);
      }
    }
  }

  const isCount = (n) => Number.isInteger(n) && n >= 0;

  /** The private-API profile endpoint. Instagram's web client no longer always serves it. */
  async function profileFromInfo(userId) {
    const { user } = await request(`/api/v1/users/${userId}/info/`);
    return { username: user?.username, followerCount: user?.follower_count, followingCount: user?.following_count };
  }

  /** Fallback: username from the account endpoint, counts from the public profile endpoint. */
  async function profileFromWeb() {
    const { user: me } = await request('/api/v1/accounts/current_user/', { edit: true });
    const { data } = await request('/api/v1/users/web_profile_info/', { username: me.username });
    const user = data?.user;
    return {
      username: user?.username ?? me.username,
      followerCount: user?.edge_followed_by?.count,
      followingCount: user?.edge_follow?.count,
    };
  }

  /**
   * Username and the follower/following counts Instagram shows on the profile.
   * These are the numbers to display: the lists can contain a few more or fewer accounts.
   * Best effort: the counts are null if no endpoint answered with usable counts,
   * and the result is null if no endpoint answered with a username either.
   */
  async function fetchProfile(userId) {
    let fallback = null;
    for (const load of [profileFromInfo, profileFromWeb]) {
      try {
        const p = await load(userId);
        if (!p.username) continue;
        if (isCount(p.followerCount) && isCount(p.followingCount)) return p;
        fallback ??= { username: p.username, followerCount: null, followingCount: null };
      } catch {
        // Try the next endpoint.
      }
    }
    return fallback;
  }

  /**
   * Loads the whole followers or following list.
   * @param {string} userId
   * @param {'followers'|'following'} kind
   * @param {{ onProgress?: (n: number) => void, onWait?: Function }} [callbacks]
   * @returns {Promise<Record<string, {u: string, n: string}>>}
   */
  async function fetchList(userId, kind, { onProgress, onWait } = {}) {
    const path = `/api/v1/friendships/${userId}/${kind}/`;
    const isPage = (d) => Array.isArray(d?.users);
    const paramsFor = (count, maxId) => {
      const params = { count };
      if (kind === 'followers') params.search_surface = 'follow_list_page';
      if (maxId) params.max_id = maxId;
      return params;
    };

    // First page: find the largest page size Instagram accepts, without the long retry waits.
    // The smallest size goes through the normal retry path, as before.
    let pageSize = PAGE_SIZES[PAGE_SIZES.length - 1];
    let data = null;
    for (const size of PAGE_SIZES.slice(0, -1)) {
      try {
        const d = await request(path, paramsFor(size, ''));
        if (isPage(d)) {
          pageSize = size;
          data = d;
          break;
        }
      } catch {
        // Try the next smaller size.
      }
      await sleep(randomBetween(PAGE_DELAY_MS));
    }
    data ??= await requestWithRetry(path, paramsFor(pageSize, ''), isPage, onWait);

    const users = {};
    let page = 0;
    for (;;) {
      for (const u of data.users) {
        users[String(u.pk ?? u.pk_id ?? u.id)] = { u: u.username, n: u.full_name ?? '' };
      }
      const maxId = data.next_max_id ? String(data.next_max_id) : '';
      page++;
      onProgress?.(Object.keys(users).length);
      if (!maxId) return users;

      await sleep(randomBetween(page % LONG_PAUSE_EVERY === 0 ? LONG_PAUSE_MS : PAGE_DELAY_MS));
      data = await requestWithRetry(path, paramsFor(pageSize, maxId), isPage, onWait);
    }
  }

  FT.api = { currentUserId, fetchProfile, fetchList, RateLimitError };
})();
