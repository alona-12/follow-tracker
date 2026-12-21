// Entry point: wires the API, storage, diff logic and panel together.
(() => {
  'use strict';
  const FT = globalThis.FollowTracker;
  if (FT.started) return;
  FT.started = true;

  const { t, number } = FT.i18n;
  const { api, storage, diff } = FT;
  const OPEN_HASH = '#follow-tracker';

  let pendingStore = null; // result waiting for the user's confirmation
  const panel = new FT.Panel({ onCheck: runCheck, onExport: exportData, onResolvePending: resolvePending });

  async function openPanel() {
    panel.open();
    const userId = api.currentUserId();
    if (!userId) {
      panel.setState({ error: t('errNotLoggedIn') });
      return;
    }
    panel.setState({ view: diff.buildView(await storage.load(userId)) });
    if (!panel.state.profile) {
      loadProfile(userId).then((profile) => profile && panel.setState({ profile }));
    }
  }

  /** Profile with counts; remembers the username so the next lookup can read the page first. */
  async function loadProfile(userId) {
    const profile = await api.fetchProfile(userId, { knownUsername: await storage.loadUsername(userId) });
    if (profile?.username) await storage.saveUsername(userId, profile.username);
    return profile;
  }

  async function runCheck() {
    if (panel.state.running) return;
    const userId = api.currentUserId();
    if (!userId) {
      panel.setState({ error: t('errNotLoggedIn') });
      return;
    }

    pendingStore = null;
    panel.setState({ running: true, error: null, notice: null, pending: null, progress: { text: t('progressPreparing'), ratio: null } });

    try {
      const profile = await loadProfile(userId);
      if (profile) panel.setState({ profile });

      const hasCounts = profile?.followerCount != null && profile?.followingCount != null;
      const total = hasCounts ? profile.followerCount + profile.followingCount : null;
      const progress = (labelKey, loaded, expected, offset) => panel.setProgress({
        text: expected != null ? t(labelKey, number(loaded), number(expected)) : t(`${labelKey}NoTotal`, number(loaded)),
        ratio: total ? (offset + loaded) / total : null,
      });
      const onWait = ({ secondsLeft, attempt, attempts }) => panel.setProgress({
        text: t('progressWaiting', secondsLeft, attempt, attempts),
        ratio: panel.state.progress?.ratio ?? null,
      });

      let followerTotal = 0;
      const followers = await api.fetchList(userId, 'followers', {
        onWait,
        onProgress: (n) => { followerTotal = n; progress('progressFollowers', n, profile?.followerCount, 0); },
      });
      const following = await api.fetchList(userId, 'following', {
        onWait,
        onProgress: (n) => progress('progressFollowing', n, profile?.followingCount, followerTotal),
      });

      const current = await storage.load(userId);
      const counts = hasCounts ? { followers: profile.followerCount, following: profile.followingCount } : null;
      const result = diff.applyCheck(current, { followers, following }, Date.now(), counts);

      if (current.last && diff.looksIncomplete(result.prevCount, result.unfollowed.length)) {
        pendingStore = { userId, result };
        panel.setState({ pending: { unfollowedCount: result.unfollowed.length, prevCount: result.prevCount } });
      } else {
        await commit(userId, result);
      }
    } catch (err) {
      const message = err instanceof api.RateLimitError ? t('errRateLimited') : t('errGeneric', err?.message ?? String(err));
      panel.setState({ error: message });
    } finally {
      panel.setState({ running: false, progress: null });
    }
  }

  async function commit(userId, result) {
    await storage.save(userId, result.store);
    panel.setState({ view: diff.buildView(result.store), tab: result.store.last.prevDate ? 'unfollowed' : 'notFollowingBack', shown: 300 });
    chrome.runtime.sendMessage({ type: 'follow-tracker:badge', count: result.unfollowed.length }).catch(() => {});
  }

  async function resolvePending(save) {
    if (!pendingStore) return;
    const { userId, result } = pendingStore;
    pendingStore = null;
    panel.setState({ pending: null, notice: save ? null : t('noticeDiscarded') });
    if (save) await commit(userId, result);
  }

  async function exportData() {
    const userId = api.currentUserId();
    if (!userId) return;
    const data = await storage.load(userId);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), {
      href: url, download: `follow-tracker-${new Date().toISOString().slice(0, 10)}.json`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== 'follow-tracker:toggle') return;
    if (panel.isOpen && panel.state.minimized) panel.setState({ minimized: false });
    else if (panel.isOpen) panel.close();
    else openPanel();
  });

  if (location.hash === OPEN_HASH) {
    history.replaceState(null, '', location.pathname + location.search);
    openPanel();
  }
})();
