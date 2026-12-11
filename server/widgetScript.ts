export function buildWidgetJs(): string {
  return `(function () {
  if (window.__pagebotLoaded) return;
  window.__pagebotLoaded = true;

  var scriptEl = document.currentScript || (function () {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      if (scripts[i].getAttribute('data-bot-id')) return scripts[i];
    }
    return null;
  })();

  if (!scriptEl) return;

  var scriptSrc = scriptEl.getAttribute('src') || '';
  var origin = window.location.origin;
  var botId = scriptEl.getAttribute('data-bot-id') || '';
  var positionOverride = scriptEl.getAttribute('data-position') || '';

  try {
    var parsedSrc = new URL(scriptSrc, window.location.href);
    origin = parsedSrc.origin;
    if (!botId) {
      botId = parsedSrc.searchParams.get('botId') || '';
    }
  } catch (e) {}

  if (!botId) {
    console.warn('[captainAI] Missing data-bot-id attribute on widget script.');
    return;
  }

  function mountWidget() {
    if (document.getElementById('pagebot-widget-root')) return;

    var host = document.createElement('div');
    host.id = 'pagebot-widget-root';
    // Prevent Shopify themes (e.g. Dawn div:empty { display: none; }) from hiding the shadow host
    host.style.setProperty('display', 'block', 'important');
    host.style.setProperty('position', 'relative', 'important');
    host.style.setProperty('z-index', '2147483647', 'important');
    var emptyGuard = document.createElement('span');
    emptyGuard.style.display = 'none';
    host.appendChild(emptyGuard);
    document.body.appendChild(host);

    var shadow = host.attachShadow({ mode: 'open' });
    var state = {
      open: false,
      loading: false,
      sessionId: null,
      feedbackSent: null,
      resolvedBottom: 20,
      config: {
        name: 'Support Assistant',
        accentColor: '#DC2626',
        position: positionOverride === 'bottom-right' ? 'bottom-right' : 'bottom-left',
        bottomOffset: 20,
        avoidCornerOverlap: true,
        launcherLabel: 'Chat with us',
        greeting: 'Hi! How can I help you today?',
        placeholder: 'Type your message...',
        starterQuestions: [],
        collectFeedback: true
      },
      messages: []
    };

    function computeCornerBottom() {
      var cfg = state.config || {};
      var base = Number(cfg.bottomOffset);
      if (!isFinite(base) || base < 12) base = 20;
      if (base > 240) base = 240;

      if (cfg.avoidCornerOverlap === false) {
        return base;
      }

      var vw = window.innerWidth || document.documentElement.clientWidth || 1024;
      var vh = window.innerHeight || document.documentElement.clientHeight || 768;
      var isLeft = cfg.position === 'bottom-left';
      var maxAllowed = Math.max(base, Math.min(240, vh - 140));
      var best = base;

      try {
        var nodes = document.body ? document.body.getElementsByTagName('*') : [];
        for (var i = 0; i < nodes.length; i++) {
          var el = nodes[i];
          if (!el || el === host || host.contains(el)) continue;

          var cs = window.getComputedStyle(el);
          if (!cs) continue;
          if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;

          var rect = el.getBoundingClientRect();
          if (!rect || rect.width < 16 || rect.height < 16 || rect.width > 260 || rect.height > 180) continue;
          if (rect.top >= vh || rect.bottom <= vh - 240) continue;

          var inCorner = isLeft
            ? (rect.left <= 180 && rect.right <= 280)
            : ((vw - rect.right) <= 180 && rect.left >= (vw - 280));
          if (!inCorner) continue;

          var candidate = Math.ceil(vh - rect.top) + 12;
          if (candidate > best) {
            best = candidate;
          }
        }
      } catch (e) {}

      return Math.min(best, maxAllowed);
    }

    function applyPlacementStyles() {
      var nextBottom = computeCornerBottom();
      state.resolvedBottom = nextBottom;
      var wrap = shadow.querySelector('.pb-wrap');
      if (wrap) {
        wrap.style.bottom = nextBottom + 'px';
      }
      var panel = shadow.querySelector('.pb-panel');
      if (panel) {
        panel.style.maxHeight = 'calc(100vh - ' + (nextBottom + 76) + 'px)';
      }
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function render() {
      var cfg = state.config;
      var isLeft = cfg.position === 'bottom-left';
      var sideCss = isLeft ? 'left: 20px;' : 'right: 20px;';
      var accent = cfg.accentColor || '#DC2626';
      var bottomPx = computeCornerBottom();
      state.resolvedBottom = bottomPx;

      var css = [
        ':host { all: initial; display: block !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }',
        '.pb-wrap { position: fixed; bottom: ' + bottomPx + 'px; ' + sideCss + ' z-index: 2147483647; display: flex; flex-direction: column; align-items: ' + (isLeft ? 'flex-start' : 'flex-end') + '; gap: 12px; transition: bottom 180ms ease; }',
        '.pb-launcher { display: inline-flex; align-items: center; gap: 8px; height: 46px; padding: 0 18px; border-radius: 9999px; border: none; background: ' + accent + '; color: #ffffff; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.18); transition: transform 150ms ease, opacity 150ms ease; }',
      '.pb-launcher:hover { transform: translateY(-1px); }',
      '.pb-panel { width: 370px; max-width: calc(100vw - 32px); height: 520px; max-height: calc(100vh - ' + (bottomPx + 76) + 'px); background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 20px 45px rgba(15, 23, 42, 0.18); display: flex; flex-direction: column; overflow: hidden; }',
      '.pb-header { background: ' + accent + '; color: #ffffff; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; }',
      '.pb-title { font-size: 15px; font-weight: 600; margin: 0; }',
      '.pb-close { background: rgba(255,255,255,0.18); border: none; color: #ffffff; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; font-size: 16px; line-height: 1; }',
      '.pb-messages { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #f8fafc; }',
      '.pb-msg { max-width: 85%; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }',
      '.pb-msg-user { align-self: flex-end; background: ' + accent + '; color: #ffffff; border-bottom-right-radius: 4px; }',
      '.pb-msg-bot { align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid #e2e8f0; border-bottom-left-radius: 4px; }',
      '.pb-citations { margin-top: 6px; padding-top: 6px; border-top: 1px solid #f1f5f9; font-size: 11px; color: #64748b; }',
      '.pb-starters { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 10px; background: #f8fafc; }',
      '.pb-starter { background: #ffffff; border: 1px solid #cbd5e1; color: #1e293b; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; text-align: left; }',
      '.pb-starter:hover { border-color: ' + accent + '; color: ' + accent + '; }',
      '.pb-feedback { display: flex; align-items: center; justify-content: space-between; padding: 6px 14px; background: #ffffff; border-top: 1px solid #f1f5f9; font-size: 11.5px; color: #64748b; }',
      '.pb-fb-btns { display: flex; gap: 6px; }',
      '.pb-fb-btn { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 3px 8px; font-size: 11.5px; cursor: pointer; color: #334155; }',
      '.pb-fb-btn.active { border-color: ' + accent + '; color: ' + accent + '; font-weight: 600; }',
      '.pb-form { display: flex; gap: 8px; padding: 10px 12px; background: #ffffff; border-top: 1px solid #e2e8f0; }',
      '.pb-input { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 13.5px; outline: none; color: #0f172a; }',
      '.pb-input:focus { border-color: ' + accent + '; }',
      '.pb-send { background: ' + accent + '; color: #ffffff; border: none; border-radius: 8px; padding: 0 14px; font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.pb-send:disabled { opacity: 0.5; cursor: not-allowed; }'
    ].join('\\n');

    var messagesHtml = state.messages.map(function (m) {
      var cls = m.role === 'user' ? 'pb-msg pb-msg-user' : 'pb-msg pb-msg-bot';
      var citesHtml = '';
      if (m.citations && m.citations.length) {
        citesHtml = '<div class="pb-citations">Sources: ' + m.citations.map(function (c) {
          return escapeHtml(c.sourceTitle);
        }).join(', ') + '</div>';
      }
      return '<div class="' + cls + '">' + escapeHtml(m.content) + citesHtml + '</div>';
    }).join('');

    if (state.loading) {
      messagesHtml += '<div class="pb-msg pb-msg-bot">Thinking...</div>';
    }

    var startersHtml = '';
    if (state.messages.length <= 1 && cfg.starterQuestions && cfg.starterQuestions.length) {
      startersHtml = '<div class="pb-starters">' + cfg.starterQuestions.map(function (q, idx) {
        return '<button type="button" class="pb-starter" data-starter-idx="' + idx + '">' + escapeHtml(q) + '</button>';
      }).join('') + '</div>';
    }

    var feedbackHtml = '';
    if (cfg.collectFeedback && state.sessionId && state.messages.length >= 2) {
      feedbackHtml = '<div class="pb-feedback"><span>Was this helpful?</span><div class="pb-fb-btns">' +
        '<button type="button" class="pb-fb-btn ' + (state.feedbackSent === 'positive' ? 'active' : '') + '" data-fb="positive">Yes</button>' +
        '<button type="button" class="pb-fb-btn ' + (state.feedbackSent === 'negative' ? 'active' : '') + '" data-fb="negative">No</button>' +
        '</div></div>';
    }

    var panelHtml = state.open ? (
      '<div class="pb-panel" role="dialog" aria-label="' + escapeHtml(cfg.name) + '">' +
        '<div class="pb-header">' +
          '<div class="pb-title">' + escapeHtml(cfg.name) + '</div>' +
          '<button type="button" class="pb-close" aria-label="Close chat">×</button>' +
        '</div>' +
        '<div class="pb-messages" id="pb-scroll">' + messagesHtml + '</div>' +
        startersHtml +
        feedbackHtml +
        '<form class="pb-form">' +
          '<input type="text" class="pb-input" placeholder="' + escapeHtml(cfg.placeholder || 'Ask a question...') + '" />' +
          '<button type="submit" class="pb-send" ' + (state.loading ? 'disabled' : '') + '>Send</button>' +
        '</form>' +
      '</div>'
    ) : '';

    shadow.innerHTML = '<style>' + css + '</style><div class="pb-wrap">' + panelHtml +
      '<button type="button" class="pb-launcher" aria-label="' + escapeHtml(cfg.launcherLabel) + '">' +
        '<span>' + (state.open ? 'Close' : escapeHtml(cfg.launcherLabel)) + '</span>' +
      '</button></div>';

    var launcher = shadow.querySelector('.pb-launcher');
    if (launcher) {
      launcher.addEventListener('click', function () {
        state.open = !state.open;
        render();
      });
    }

    var closeBtn = shadow.querySelector('.pb-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        state.open = false;
        render();
      });
    }

    var starterBtns = shadow.querySelectorAll('.pb-starter');
    starterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-starter-idx'));
        var q = cfg.starterQuestions[idx];
        if (q) sendMessage(q);
      });
    });

    var fbBtns = shadow.querySelectorAll('.pb-fb-btn');
    fbBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rating = btn.getAttribute('data-fb');
        if (rating && state.sessionId) sendFeedback(rating);
      });
    });

    var form = shadow.querySelector('.pb-form');
    var input = shadow.querySelector('.pb-input');
    if (form && input) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = input.value.trim();
        if (!text || state.loading) return;
        sendMessage(text);
      });
    }

    var scroller = shadow.getElementById('pb-scroll');
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function sendFeedback(rating) {
    state.feedbackSent = rating;
    render();
    fetch(origin + '/api/widget/' + encodeURIComponent(botId) + '/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: state.sessionId, rating: rating })
    }).catch(function () {});
  }

  function sendMessage(text) {
    state.messages.push({ role: 'user', content: text });
    state.loading = true;
    render();

    fetch(origin + '/api/widget/' + encodeURIComponent(botId) + '/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: state.sessionId,
        message: text,
        pageUrl: window.location.href,
        sourceChannel: 'widget'
      })
    })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.error || 'Failed to reply');
          return data;
        });
      })
      .then(function (data) {
        state.sessionId = data.sessionId;
        state.messages.push({
          role: 'assistant',
          content: data.reply,
          citations: data.citations || []
        });
      })
      .catch(function (err) {
        state.messages.push({
          role: 'assistant',
          content: err && err.message ? err.message : 'Unable to reach assistant right now.'
        });
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  window.CaptainAI = {
    open: function () { state.open = true; render(); },
    close: function () { state.open = false; render(); },
    toggle: function () { state.open = !state.open; render(); },
    reposition: applyPlacementStyles
  };
  window.PageBot = window.CaptainAI;

  var placementTimer = null;
  function schedulePlacementRefresh() {
    if (placementTimer) clearTimeout(placementTimer);
    placementTimer = setTimeout(applyPlacementStyles, 120);
  }

  window.addEventListener('resize', schedulePlacementRefresh);
  if (typeof MutationObserver !== 'undefined' && document.body) {
    try {
      var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          if (mutations[i].target !== host && !host.contains(mutations[i].target)) {
            schedulePlacementRefresh();
            break;
          }
        }
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    } catch (e) {}
  }
  setTimeout(applyPlacementStyles, 400);
  setTimeout(applyPlacementStyles, 1500);
  setTimeout(applyPlacementStyles, 3200);

    fetch(origin + '/api/widget/' + encodeURIComponent(botId) + '/config')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (cfg) {
          if (positionOverride === 'bottom-left' || positionOverride === 'bottom-right') {
            cfg.position = positionOverride;
          } else if (!cfg.position) {
            cfg.position = 'bottom-left';
          }
          state.config = cfg;
          state.messages = [{ role: 'assistant', content: cfg.greeting || 'Hi! How can I help?' }];
        } else {
          state.messages = [{ role: 'assistant', content: state.config.greeting }];
        }
        render();
      })
      .catch(function () {
        state.messages = [{ role: 'assistant', content: state.config.greeting }];
        render();
      });
  }

  if (document.body) {
    mountWidget();
  } else {
    document.addEventListener('DOMContentLoaded', mountWidget);
  }
})();`;
}
