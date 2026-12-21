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
      headers: {
        'X-IG-App-ID': WEB_APP_ID,
        'X-Requested-With': 'XMLHttpRequest',
        // Sent by the web client on every request; some endpoints refuse requests without it.
        'X-IG-WWW-Claim': sessionStorage.getItem('www-claim-v2') ?? '0',
        'X-CSRFToken': document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] ?? '',
      },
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
  const warn = (what, err) => console.warn(`[Follow Tracker] ${what} failed:`, err?.message ?? err);

  /** The private-API profile endpoint. Instagram's web client no longer always serves it. */
  async function profileFromInfo(userId) {
    const { user } = await request(`/api/v1/users/${userId}/info/`);
    return { username: user?.username, followerCount: user?.follower_count, followingCount: user?.following_count };
  }

  /** Username of the logged-in user from the endpoints behind the "Edit profile" page. */
  async function usernameFromApi() {
    try {
      const { form_data: form } = await request('/api/v1/accounts/edit/web_form_data/');
      if (form?.username) return form.username;
    } catch (err) {
      warn('accounts/edit/web_form_data', err);
    }
    try {
      const { user } = await request('/api/v1/accounts/current_user/', { edit: true });
      if (user?.username) return user.username;
    } catch (err) {
      warn('accounts/current_user', err);
    }
    return null;
  }

  /**
   * Counts read from the page when it shows the profile of `username`: exactly what the user sees.
   * Tries the followers/following links in the profile header, then the page description
   * ("357 Followers, 278 Following, 177 Posts - … (@username)").
   */
  function profileFromPage(username) {
    const pathUser = location.pathname.split('/').filter(Boolean)[0]?.toLowerCase();
    if (!pathUser) return null;
    // Without a known username, the "Edit profile" link in the profile header shows it is the user's own page.
    if (username ? pathUser !== username.toLowerCase() : !document.querySelector('main header a[href="/accounts/edit/"]')) {
      return null;
    }
    username ??= pathUser;

    const countOf = (list) => {
      for (const link of document.querySelectorAll(`a[href*="/${list}"]`)) {
        const path = new URL(link.href, location.origin).pathname.toLowerCase().replace(/\/+$/, '');
        if (path !== `/${pathUser}/${list}`) continue;
        const n = FT.diff.parseCount(link.querySelector('[title]')?.getAttribute('title'))
          ?? FT.diff.parseCount(link.textContent);
        if (n != null) return n;
      }
      return null;
    };
    let followerCount = countOf('followers');
    let followingCount = countOf('following');

    // Current layout: the counts are "#" links in a row of three: posts, followers, following.
    if (followerCount == null || followingCount == null) {
      for (const row of document.querySelectorAll('main header div')) {
        if (row.children.length !== 3) continue;
        const counts = FT.diff.statRowCounts([...row.children].map((el) => el.innerText));
        if (counts) {
          followerCount ??= counts.followers;
          followingCount ??= counts.following;
          break;
        }
      }
    }

    // Last resort: the page description. It can lag behind the header by a few accounts.
    if (followerCount == null || followingCount == null) {
      for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:description"]')) {
        const counts = FT.diff.parseDescriptionCounts(meta.content, pathUser);
        if (counts) {
          followerCount ??= counts.followers;
          followingCount ??= counts.following;
          break;
        }
      }
    }
    return { username, followerCount, followingCount };
  }

  /** Counts from the public profile endpoint, by username. */
  async function profileFromWeb(username) {
    const { data } = await request('/api/v1/users/web_profile_info/', { username });
    const user = data?.user;
    return {
      username: user?.username ?? username,
      followerCount: user?.edge_followed_by?.count,
      followingCount: user?.edge_follow?.count,
    };
  }

  /**
   * Username and the follower/following counts Instagram shows on the profile.
   * These are the numbers to display: the lists can contain a few more or fewer accounts.
   * Best effort: the counts are null if no source gave usable counts,
   * and the result is null if no source gave a username either.
   */
  async function fetchProfile(userId, { knownUsername = null } = {}) {
    const valid = (p) => p && isCount(p.followerCount) && isCount(p.followingCount);
    const found = (p, source) => {
      console.info(`[Follow Tracker] profile counts from ${source}: ${p.followerCount} followers, ${p.followingCount} following`);
      return p;
    };

    // The user's own profile page shows the exact counts and costs no request,
    // so it goes first, even when the username isn't known yet. The endpoints below are rate-limited (HTTP 429) after a few checks.
    let page = profileFromPage(knownUsername);
    if (valid(page)) return found(page, 'the profile page');

    let username = knownUsername;
    try {
      const p = await profileFromInfo(userId);
      if (valid(p) && p.username) return found(p, 'users/info');
      username = p.username ?? username;
    } catch (err) {
      warn('users/info', err);
    }

    username ??= await usernameFromApi();
    if (username) {
      try {
        const p = await profileFromWeb(username);
        if (valid(p)) return found(p, 'users/web_profile_info');
      } catch (err) {
        warn('users/web_profile_info', err);
      }
    }

    page = profileFromPage(username);
    if (valid(page)) return found(page, 'the profile page');
    if (username) console.warn('[Follow Tracker] no profile counts found; open your profile page and check again');
    return username ? { username, followerCount: null, followingCount: null } : null;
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
