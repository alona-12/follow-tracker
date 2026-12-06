// Service worker: toolbar button and badge.
'use strict';

const INSTAGRAM_URL = 'https://www.instagram.com/';
const OPEN_HASH = '#follow-tracker';
const isInstagram = (url) => typeof url === 'string' && url.startsWith(INSTAGRAM_URL);

chrome.action.onClicked.addListener(async (tab) => {
  await chrome.action.setBadgeText({ text: '' });

  if (tab && isInstagram(tab.url)) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'follow-tracker:toggle' });
      return;
    } catch {
      // The tab was opened before the extension was installed or updated,
      // so the content script is not there yet. Reload it with the panel open.
      await chrome.tabs.update(tab.id, { url: INSTAGRAM_URL + OPEN_HASH });
      return;
    }
  }
  await chrome.tabs.create({ url: INSTAGRAM_URL + OPEN_HASH });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type !== 'follow-tracker:badge') return;
  const count = Number(msg.count) || 0;
  chrome.action.setBadgeBackgroundColor({ color: '#e5484d' });
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
});
