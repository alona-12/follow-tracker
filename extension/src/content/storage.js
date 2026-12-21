// Persistence in chrome.storage.local, one record per Instagram account.
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});

  const keyFor = (userId) => `followTracker:${userId}`;
  // Key used by the earlier console-script version, kept for one-time migration.
  const legacyKeyFor = (userId) => `ig-follow-tracker:${userId}`;

  const emptyStore = () => ({ last: null, events: [] });

  async function load(userId) {
    const key = keyFor(userId);
    const { [key]: stored } = await chrome.storage.local.get(key);
    if (stored) return stored;

    const legacy = readLegacy(userId);
    if (legacy) {
      await chrome.storage.local.set({ [key]: legacy });
      return legacy;
    }
    return emptyStore();
  }

  function readLegacy(userId) {
    try {
      const parsed = JSON.parse(localStorage.getItem(legacyKeyFor(userId)));
      return parsed?.last ? parsed : null;
    } catch {
      return null;
    }
  }

  function save(userId, store) {
    return chrome.storage.local.set({ [keyFor(userId)]: store });
  }

  // Username of each account, remembered so the profile page can be read without a request.
  const usernameKeyFor = (userId) => `followTracker:${userId}:username`;

  async function loadUsername(userId) {
    const key = usernameKeyFor(userId);
    const { [key]: username } = await chrome.storage.local.get(key);
    return typeof username === 'string' && username ? username : null;
  }

  function saveUsername(userId, username) {
    return chrome.storage.local.set({ [usernameKeyFor(userId)]: username });
  }

  FT.storage = { load, save, loadUsername, saveUsername };
})();
