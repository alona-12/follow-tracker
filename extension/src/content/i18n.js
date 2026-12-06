// Localization and formatting helpers.
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});

  const locale = chrome.i18n.getUILanguage();
  const numberFmt = new Intl.NumberFormat(locale);
  const dateFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const relFmt = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  /** Translated message; falls back to the key so missing strings are visible. */
  function t(key, ...subs) {
    return chrome.i18n.getMessage(key, subs.map(String)) || key;
  }

  function timeAgo(timestamp, now = Date.now()) {
    const minutes = Math.round((timestamp - now) / 60000);
    if (Math.abs(minutes) < 60) return relFmt.format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return relFmt.format(hours, 'hour');
    return relFmt.format(Math.round(hours / 24), 'day');
  }

  FT.i18n = {
    t,
    timeAgo,
    number: (n) => numberFmt.format(n),
    date: (ts) => dateFmt.format(ts),
  };
})();
