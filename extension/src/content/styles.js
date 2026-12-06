// Panel styles, applied inside a Shadow DOM so they never clash with Instagram's CSS.
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});

  FT.styles = `
  :host { all: initial; }
  :host([hidden]) { display: none !important; }
  * { box-sizing: border-box; }
  .panel {
    --bg: #ffffff; --bg2: #f5f5f7; --fg: #111114; --fg2: #6b6b76; --line: #ececf0;
    --accent: #6d4aff; --red: #e5484d; --green: #12a150; --chip: #f0f0f4;
    position: fixed; top: 16px; right: 16px; width: 400px; height: min(640px, calc(100vh - 32px));
    display: flex; flex-direction: column; overflow: hidden;
    background: var(--bg); color: var(--fg); border-radius: 20px;
    box-shadow: 0 20px 60px rgba(20,10,60,.28), 0 2px 8px rgba(0,0,0,.08);
    font: 14px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    z-index: 2147483647;
  }
  .panel.enter { animation: pop .18s ease-out; }
  .panel[hidden], .bubble[hidden], .head-bar[hidden] { display: none; }
  .stat-num, .cnt, .me-sub, .bubble-badge, .tag { font-variant-numeric: tabular-nums; }
  @media (prefers-color-scheme: dark) {
    .panel { --bg: #17171c; --bg2: #212128; --fg: #f2f2f5; --fg2: #9a9aa6; --line: #2a2a33; --chip: #26262e; --accent: #9b85ff; }
  }
  @keyframes pop { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: none; } }

  .head {
    position: relative; flex: none; padding: 16px 16px 14px; color: #fff;
    background: linear-gradient(120deg, #fcb045 0%, #fd1d1d 45%, #833ab4 100%);
  }
  .head-row { display: flex; align-items: center; gap: 12px; }
  .head { cursor: grab; user-select: none; touch-action: none; }
  .panel.dragging { transition: none; box-shadow: 0 28px 70px rgba(20,10,60,.35); }
  .panel.dragging .head { cursor: grabbing; }
  .me-pic { width: 46px; height: 46px; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); flex: none; display: block; }
  .me-text { min-width: 0; flex: 1; }
  .me-name { font-weight: 700; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .me-sub { font-size: 12px; opacity: .9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .head-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,.25); overflow: hidden; }
  .head-bar > div { height: 100%; width: 0; background: #fff; transition: width .3s; }
  .head-bar.indet > div { width: 35%; animation: indet 1.2s ease-in-out infinite; }
  .head-btns { margin-left: auto; display: flex; gap: 6px; flex: none; }
  .icon-btn {
    width: 32px; height: 32px; border-radius: 50%; border: none; cursor: pointer;
    background: rgba(255,255,255,.2); color: #fff; font-size: 16px; display: flex; align-items: center; justify-content: center;
    transition: background .15s;
  }
  .icon-btn:hover { background: rgba(255,255,255,.35); }
  .icon-btn:disabled { opacity: .5; cursor: default; }
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  @keyframes indet { from { margin-left: -35%; } to { margin-left: 100%; } }

  .stats { flex: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 14px 16px 6px; }
  .stat { position: relative; font: inherit; color: inherit; width: 100%; background: var(--bg2); border-radius: 14px; padding: 10px 8px; text-align: center; cursor: pointer; border: 2px solid transparent; transition: border-color .15s, background .15s; }
  .stat:hover { background: var(--chip); }
  .stat.on { border-color: var(--accent); }
  .stat-num { font-size: 18px; font-weight: 700; }
  .stat-num.red { color: var(--red); } .stat-num.green { color: var(--green); }
  .stat-label { font-size: 11px; color: var(--fg2); margin-top: 2px; }
  .stat-delta { position: absolute; top: 5px; right: 7px; font-size: 10px; font-weight: 700; color: var(--fg2); }
  .stat-delta.pos { color: var(--green); } .stat-delta.neg { color: var(--red); }

  .tabs { flex: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 16px; }
  .tab { flex: none; border: none; cursor: pointer; padding: 6px 12px; border-radius: 999px; background: var(--chip); color: var(--fg); font: inherit; font-size: 13px; }
  .tab.on { background: var(--fg); color: var(--bg); }
  .tab .cnt { opacity: .6; margin-left: 4px; }

  .search { flex: none; margin: 4px 16px 8px; position: relative; }
  .search input {
    width: 100%; padding: 9px 12px 9px 34px; border-radius: 12px; border: 1px solid var(--line);
    background: var(--bg2); color: var(--fg); font: inherit; outline: none;
  }
  .search input:focus { border-color: var(--accent); }
  .search span { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--fg2); font-size: 16px; }

  .list { overflow-y: auto; overscroll-behavior: contain; padding: 0 8px 8px; flex: 1; min-height: 0; }
  .hint { margin: 0 8px 6px; font-size: 12px; color: var(--fg2); padding: 0 8px; }
  .row { display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 14px; text-decoration: none; color: inherit; transition: background .12s; }
  .row:hover, .row:focus-visible { background: var(--bg2); outline: none; }
  .av { width: 44px; height: 44px; border-radius: 50%; flex: none; display: block; }
  .open { flex: none; color: var(--fg2); opacity: 0; font-size: 15px; transition: opacity .12s; }
  .row:hover .open, .row:focus-visible .open { opacity: 1; }
  .who { min-width: 0; flex: 1; }
  .who strong { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
  .who small { display: block; color: var(--fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px; }
  .tag { flex: none; font-size: 11px; padding: 3px 8px; border-radius: 999px; background: var(--chip); color: var(--fg2); }
  .tag.red { background: rgba(229,72,77,.12); color: var(--red); }
  .tag.green { background: rgba(18,161,80,.12); color: var(--green); }
  .more { display: block; margin: 6px auto; border: none; background: var(--chip); color: var(--fg); padding: 8px 14px; border-radius: 999px; cursor: pointer; font: inherit; font-size: 13px; }

  .empty { text-align: center; padding: 28px 16px; color: var(--fg2); }
  .empty .big { font-size: 34px; margin-bottom: 6px; }

  .welcome { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 22px 24px; text-align: center; }
  .welcome h3 { margin: 0 0 6px; font-size: 17px; }
  .welcome p { margin: 0 0 16px; color: var(--fg2); font-size: 13px; }
  .cta {
    border: none; cursor: pointer; color: #fff; font: inherit; font-weight: 600; padding: 11px 20px; border-radius: 999px;
    background: linear-gradient(120deg, #fd1d1d, #833ab4); box-shadow: 0 6px 18px rgba(131,58,180,.35);
  }
  .cta:disabled { opacity: .6; cursor: default; }
  .note { flex: none; margin: 10px 16px 0; padding: 10px 12px; border-radius: 12px; background: var(--bg2); font-size: 13px; }
  .note.err { background: rgba(229,72,77,.12); color: var(--red); }
  .note-actions { display: flex; gap: 8px; margin-top: 8px; }
  .btn { border: 1px solid var(--line); background: var(--bg); color: var(--fg); font: inherit; font-size: 13px; padding: 6px 12px; border-radius: 999px; cursor: pointer; }
  .btn.primary { background: var(--fg); color: var(--bg); border-color: var(--fg); }

  .bubble {
    position: fixed; top: 16px; right: 16px; width: 56px; height: 56px; padding: 0; border: 3px solid #fff; border-radius: 50%;
    background: none; cursor: pointer; z-index: 2147483647; box-shadow: 0 10px 30px rgba(20,10,60,.3);
    animation: pop .18s ease-out; transition: transform .15s;
  }
  .bubble:hover { transform: scale(1.06); }
  .bubble-dog { width: 100%; height: 100%; display: block; border-radius: 50%; }
  .bubble-badge {
    position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px;
    background: #e5484d; color: #fff; font: 700 11px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center;
  }
  .foot { flex: none; display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; border-top: 1px solid var(--line); font-size: 11px; color: var(--fg2); }
  .foot button { border: none; background: none; padding: 0; font: inherit; color: var(--accent); cursor: pointer; }
  `;
})();
