// The floating panel. Renders state; all actions are delegated to callbacks.
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});
  const { t, timeAgo, number, date } = FT.i18n;
  const { dogAvatar } = FT.dogs;

  const PAGE = 300; // rows rendered at once; "Show more" adds another page

  const TABS = [
    { id: 'unfollowed', label: 'tabUnfollowed', hint: 'hintUnfollowed', empty: ['🎉', 'emptyUnfollowed'] },
    { id: 'newFollowers', label: 'tabNew', empty: ['🌱', 'emptyNew'] },
    { id: 'notFollowingBack', label: 'tabNotFollowingBack', hint: 'hintNotFollowingBack', empty: ['🤝', 'emptyNotFollowingBack'] },
    { id: 'fans', label: 'tabFans', hint: 'hintFans', empty: ['✨', 'emptyFans'] },
    { id: 'history', label: 'tabHistory', hint: 'hintHistory', empty: ['🕓', 'emptyHistory'] },
  ];

  const MARGIN = 16; // min distance between the panel and the window edge

  /** Tiny hyperscript helper. Text goes through textContent, never innerHTML. */
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props ?? {})) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'style') Object.assign(node.style, value);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) if (child != null && child !== false) node.append(child);
    return node;
  }

  const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

  class Panel {
    /**
     * @param {{ onCheck: () => void, onExport: () => void, onResolvePending: (save: boolean) => void }} actions
     */
    constructor(actions) {
      this.actions = actions;
      this.host = null;
      this.root = null;
      this.state = {
        view: null, profile: null, running: false, progress: null, minimized: false, position: null,
        error: null, notice: null, pending: null,
        tab: null, query: '', shown: PAGE,
      };
    }

    get isOpen() {
      return this.host !== null && !this.host.hidden;
    }

    open() {
      if (this.host) {
        this.host.hidden = false;
        return;
      }
      this.host = h('div', { id: 'follow-tracker-root' });
      this.root = this.host.attachShadow({ mode: 'closed' });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(FT.styles);
      this.root.adoptedStyleSheets = [sheet];
      document.documentElement.append(this.host);
      this.onKeyDown = (event) => {
        if (event.key === 'Escape' && this.isOpen && !this.state.minimized) this.close();
      };
      document.addEventListener('keydown', this.onKeyDown);
      this.render();
    }

    /** Hides while a check runs (so it can finish), otherwise removes the panel. */
    close() {
      if (!this.host) return;
      if (this.state.running) {
        this.host.hidden = true;
        return;
      }
      document.removeEventListener('keydown', this.onKeyDown);
      this.host.remove();
      this.host = null;
      this.root = null;
    }

    toggle() {
      if (this.isOpen) this.close();
      else this.open();
    }

    setState(patch) {
      Object.assign(this.state, patch);
      if (!this.state.tab && this.state.view) {
        this.state.tab = this.state.view.prevDate ? 'unfollowed' : 'notFollowingBack';
      }
      this.render();
    }

    /** Progress changes often, so it is updated in place without a full render. */
    setProgress(progress) {
      this.state.progress = progress;
      const box = this.root?.querySelector('.progress');
      if (!box) return this.render();
      box.replaceWith(this.renderProgress());
    }

    // ---------- rendering ----------

    render() {
      if (!this.root) return;
      const { view, minimized } = this.state;
      const panel = minimized ? this.renderBubble() : h('section', { class: 'panel', role: 'dialog', 'aria-label': t('extName') },
        this.renderHeader(),
        this.state.running && this.state.progress ? this.renderProgress() : null,
        this.renderNotes(),
        view ? this.renderResults() : this.renderWelcome(),
        this.renderFooter(),
      );
      const scrollTop = this.root.querySelector('.list')?.scrollTop ?? 0;
      this.applyPosition(panel);
      this.root.querySelector('.panel, .bubble')?.remove();
      this.root.append(panel);
      const list = this.root.querySelector('.list');
      if (list) list.scrollTop = scrollTop;
    }

    /** Small round button the panel collapses into. */
    renderBubble() {
      const { view, profile } = this.state;
      const count = view?.lists.unfollowed.length ?? 0;
      return h('button', {
        class: 'bubble', type: 'button', title: t('expand'), 'aria-label': t('expand'),
        onclick: () => this.setState({ minimized: false }),
      }, dogAvatar(profile?.username ?? 'me', 'bubble-dog'), count ? h('span', { class: 'bubble-badge', text: number(count) }) : null);
    }

    /** Keeps a dragged panel inside the window. */
    applyPosition(node) {
      const pos = this.state.position;
      if (!pos) return;
      const width = this.state.minimized ? 56 : 400;
      node.style.left = `${clamp(pos.x, MARGIN, innerWidth - width - MARGIN)}px`;
      node.style.top = `${clamp(pos.y, MARGIN, innerHeight - 56 - MARGIN)}px`;
      node.style.right = 'auto';
    }

    /** Drag the panel by its header. */
    startDrag(event) {
      if (event.button !== 0 || event.target.closest('button')) return;
      const panel = this.root.querySelector('.panel');
      const rect = panel.getBoundingClientRect();
      const dx = event.clientX - rect.left;
      const dy = event.clientY - rect.top;
      const move = (e) => {
        this.state.position = { x: e.clientX - dx, y: e.clientY - dy };
        this.applyPosition(panel);
      };
      const stop = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', stop);
        panel.classList.remove('dragging');
      };
      panel.classList.add('dragging');
      addEventListener('pointermove', move);
      addEventListener('pointerup', stop);
      event.preventDefault();
    }

    renderHeader() {
      const { profile, view, running } = this.state;
      const subtitle = running ? t('statusChecking') : view ? t('statusChecked', timeAgo(view.date)) : t('statusNeverChecked');
      return h('header', { class: 'head', onpointerdown: (e) => this.startDrag(e), title: t('dragHint') },
        h('div', { class: 'head-row' },
          dogAvatar(profile?.username ?? 'me', 'me-pic'),
          h('div', null,
            h('div', { class: 'me-name', text: profile?.username ? `@${profile.username}` : t('extShortName') }),
            h('div', { class: 'me-sub', text: subtitle }),
          ),
          h('div', { class: 'head-btns' },
            view ? h('button', {
              class: 'icon-btn', type: 'button', title: t('checkNow'), 'aria-label': t('checkNow'),
              disabled: running, onclick: () => this.actions.onCheck(),
            }, h('span', { class: running ? 'spin' : null, text: '↻', 'aria-hidden': 'true' })) : null,
            h('button', {
              class: 'icon-btn', type: 'button', title: t('minimize'), 'aria-label': t('minimize'),
              onclick: () => this.setState({ minimized: true }), text: '–',
            }),
            h('button', {
              class: 'icon-btn', type: 'button', title: t('close'), 'aria-label': t('close'),
              onclick: () => this.close(), text: '✕',
            }),
          ),
        ),
      );
    }

    renderProgress() {
      const p = this.state.progress ?? { text: '', ratio: null };
      const fill = h('div');
      if (p.ratio != null) fill.style.width = `${Math.min(100, p.ratio * 100)}%`;
      return h('div', { class: 'progress', role: 'status' },
        h('div', { class: 'progress-text', text: p.text }),
        h('div', { class: `bar${p.ratio == null ? ' indet' : ''}` }, fill),
      );
    }

    renderNotes() {
      const { error, notice, pending } = this.state;
      return [
        error ? h('div', { class: 'note err', role: 'alert', text: error }) : null,
        notice ? h('div', { class: 'note', text: notice }) : null,
        pending ? h('div', { class: 'note', role: 'alert' },
          h('div', { text: t('pendingText', number(pending.unfollowedCount), number(pending.prevCount)) }),
          h('div', { class: 'note-actions' },
            h('button', { class: 'btn primary', type: 'button', text: t('pendingSave'), onclick: () => this.actions.onResolvePending(true) }),
            h('button', { class: 'btn', type: 'button', text: t('pendingDiscard'), onclick: () => this.actions.onResolvePending(false) }),
          ),
        ) : null,
      ];
    }

    renderWelcome() {
      const { running } = this.state;
      return h('div', { class: 'welcome' },
        h('h3', { text: t('welcomeTitle') }),
        h('p', { text: t('welcomeText') }),
        h('button', {
          class: 'cta', type: 'button', disabled: running,
          onclick: () => this.actions.onCheck(), text: running ? t('welcomeCtaBusy') : t('welcomeCta'),
        }),
      );
    }

    renderResults() {
      const { view, tab } = this.state;
      const selectTab = (id) => this.setState({ tab: id, shown: PAGE });

      const delta = view.delta == null ? null : h('div', {
        class: `stat-delta ${view.delta > 0 ? 'pos' : view.delta < 0 ? 'neg' : ''}`,
        text: (view.delta > 0 ? '+' : '') + number(view.delta),
      });
      const stat = (value, label, target, tone, extra) => h('button', {
        class: `stat${tab === target ? ' on' : ''}`, type: 'button', onclick: () => selectTab(target),
      }, h('div', { class: `stat-num ${value ? tone : ''}`, text: number(value) }), extra, h('div', { class: 'stat-label', text: label }));

      const search = h('input', {
        type: 'search', placeholder: t('searchPlaceholder'), 'aria-label': t('searchPlaceholder'), value: this.state.query,
      });
      search.addEventListener('input', () => {
        this.state.query = search.value;
        this.state.shown = PAGE;
        this.root.querySelector('.list').replaceWith(this.renderList());
      });

      return [
        h('div', { class: 'stats' },
          stat(view.followerCount, t('statFollowers'), 'fans', '', delta),
          stat(view.followingCount, t('statFollowing'), 'notFollowingBack', ''),
          stat(view.lists.unfollowed.length, t('statUnfollowed'), 'unfollowed', 'red'),
          stat(view.lists.newFollowers.length, t('statNew'), 'newFollowers', 'green'),
        ),
        h('div', { class: 'tabs', role: 'tablist' }, TABS.map((tb) => h('button', {
          class: `tab${tab === tb.id ? ' on' : ''}`, type: 'button', role: 'tab',
          'aria-selected': String(tab === tb.id), onclick: () => selectTab(tb.id),
        }, t(tb.label), h('span', { class: 'cnt', text: number(view.lists[tb.id].length) })))),
        h('div', { class: 'search' }, h('span', { text: '⌕', 'aria-hidden': 'true' }), search),
        this.renderList(),
      ];
    }

    renderList() {
      const { view, tab, shown } = this.state;
      const meta = TABS.find((x) => x.id === tab);
      const query = this.state.query.trim().toLowerCase();
      let items = view.lists[tab];
      if (query) items = items.filter((x) => (x.u || '').toLowerCase().includes(query) || (x.n || '').toLowerCase().includes(query));

      const list = h('div', { class: 'list', role: 'tabpanel' });
      if (meta.hint) list.append(h('div', { class: 'hint', text: t(meta.hint) }));
      if (tab === 'unfollowed' || tab === 'newFollowers') {
        list.append(h('div', { class: 'hint', text: view.prevDate ? t('hintSince', date(view.prevDate)) : t('hintFirstCheck') }));
      }
      if (!items.length) {
        const [icon, key] = query ? ['🔍', 'emptySearch'] : meta.empty;
        list.append(h('div', { class: 'empty' }, h('div', { class: 'big', text: icon, 'aria-hidden': 'true' }), h('div', { text: t(key) })));
      }
      for (const item of items.slice(0, shown)) {
        const tag = tab === 'history'
          ? h('span', { class: `tag ${item.type === 'unfollow' ? 'red' : 'green'}`, text: `${t(item.type === 'unfollow' ? 'eventUnfollow' : 'eventFollow')} · ${date(item.t)}` })
          : null;
        list.append(h('a', {
          class: 'row', href: `https://www.instagram.com/${encodeURIComponent(item.u)}/`, target: '_blank', rel: 'noopener noreferrer',
        },
          dogAvatar(item.id, 'av'),
          h('div', { class: 'who' }, h('strong', { text: item.u }), item.n ? h('small', { text: item.n }) : null),
          tag,
          h('span', { class: 'open', text: '↗', 'aria-hidden': 'true' }),
        ));
      }
      if (items.length > shown) {
        list.append(h('button', {
          class: 'more', type: 'button', text: t('showMore', number(items.length - shown)),
          onclick: () => {
            this.state.shown += PAGE;
            list.replaceWith(this.renderList());
          },
        }));
      }
      return list;
    }

    renderFooter() {
      return h('footer', { class: 'foot' },
        h('span', { text: `🔒 ${t('footerPrivacy')}` }),
        this.state.view ? h('button', { type: 'button', text: t('exportData'), onclick: () => this.actions.onExport() }) : null,
      );
    }
  }

  FT.Panel = Panel;
})();
