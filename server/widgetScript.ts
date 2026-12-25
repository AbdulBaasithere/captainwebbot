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

  var storageKey = 'captainai_widget_v1_' + botId;

  function loadStoredState() {
    try {
      var raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveStoredState(state) {
    try {
      var payload = {
        sessionId: state.sessionId,
        feedbackSent: state.feedbackSent,
        leadSubmitted: state.leadSubmitted,
        messages: Array.isArray(state.messages) ? state.messages.slice(-40) : []
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearStoredState() {
    try {
      window.localStorage.removeItem(storageKey);
    } catch (e) {}
  }

  function toSafeHttpUrl(url) {
    if (!url || typeof url !== 'string') return '';
    var trimmed = url.trim();
    try {
      var parsed = new URL(trimmed, origin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
      return '';
    } catch (e) {
      return '';
    }
  }

  function resolveLogoUrl(rawLogo) {
    if (rawLogo && typeof rawLogo === 'string' && rawLogo.trim()) {
      var safe = toSafeHttpUrl(rawLogo.trim());
      if (safe) return safe;
    }
    return origin + '/assets/aistudio/web-logo_d6af1701.png';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
    var restored = loadStoredState();

    var state = {
      open: false,
      loading: false,
      sessionId: restored && typeof restored.sessionId === 'string' ? restored.sessionId : null,
      feedbackSent: restored && restored.feedbackSent ? restored.feedbackSent : null,
      leadSubmitted: Boolean(restored && restored.leadSubmitted),
      showLeadForm: false,
      leadPromptVisible: false,
      leadSubmitting: false,
      leadError: '',
      leadDraft: { name: '', email: '', phone: '', note: '' },
      resolvedBottom: 20,
      config: {
        name: 'Support Assistant',
        language: 'auto',
        accentColor: '#DC2626',
        position: positionOverride === 'bottom-right' ? 'bottom-right' : 'bottom-left',
        bottomOffset: 20,
        avoidCornerOverlap: true,
        launcherStyle: 'icon',
        launcherLogoUrl: '',
        launcherLabel: 'Chat with us',
        greeting: 'Hi! How can I help you today?',
        placeholder: 'Type your message...',
        starterQuestions: [],
        collectFeedback: true,
        enableLeadCapture: true,
        leadPromptText: 'Want our team to follow up? Leave your name and email.'
      },
      messages: restored && Array.isArray(restored.messages) && restored.messages.length ? restored.messages : []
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
        panel.style.maxHeight = 'calc(100vh - ' + (nextBottom + 84) + 'px)';
      }
    }

    function getCopy() {
      var isAr = state.config && state.config.language === 'ar';
      if (isAr) {
        return {
          isAr: true,
          dir: 'rtl',
          lang: 'ar',
          sources: 'المصادر:',
          thinking: 'جارٍ التفكير...',
          leaveDetails: 'اترك بياناتك',
          leadSaved: 'شكراً! تم إرسال بياناتك إلى فريقنا.',
          contactTitle: 'تواصل مع فريقنا',
          closeForm: 'إغلاق نموذج التواصل',
          namePh: 'الاسم *',
          emailPh: 'البريد الإلكتروني *',
          phonePh: 'رقم الهاتف (اختياري)',
          notePh: 'كيف يمكننا مساعدتك؟',
          sending: 'جارٍ الإرسال...',
          requestFollowUp: 'اطلب متابعة',
          helpful: 'هل كان هذا مفيداً؟',
          yes: 'نعم',
          no: 'لا',
          talkToHuman: 'تحدث مع فريقنا',
          reset: 'جديد',
          resetTitle: 'بدء محادثة جديدة',
          closeChat: 'إغلاق المحادثة',
          closePill: 'إغلاق',
          send: 'إرسال',
          defaultGreeting: 'مرحباً! كيف يمكنني مساعدتك اليوم؟',
          defaultPlaceholder: 'اكتب سؤالك...',
          defaultLeadPrompt: 'هل تود أن يتواصل معك فريقنا؟ اترك اسمك وبريدك الإلكتروني.',
          errName: 'يرجى إدخال اسمك.',
          errEmail: 'يرجى إدخال بريد إلكتروني صحيح.',
          errLeadFail: 'تعذر إرسال البيانات الآن.',
          errReplyFail: 'تعذر الاتصال بالمساعد الآن.'
        };
      }
      return {
        isAr: false,
        dir: 'ltr',
        lang: 'en',
        sources: 'Sources:',
        thinking: 'Thinking...',
        leaveDetails: 'Leave details',
        leadSaved: 'Thanks! Your contact details were sent to our team.',
        contactTitle: 'Contact our team',
        closeForm: 'Close contact form',
        namePh: 'Your name *',
        emailPh: 'Your email *',
        phonePh: 'Phone (optional)',
        notePh: 'How can we help?',
        sending: 'Sending...',
        requestFollowUp: 'Request follow-up',
        helpful: 'Helpful?',
        yes: 'Yes',
        no: 'No',
        talkToHuman: 'Talk to human',
        reset: 'Reset',
        resetTitle: 'Start new conversation',
        closeChat: 'Close chat',
        closePill: 'Close',
        send: 'Send',
        defaultGreeting: 'Hi! How can I help you today?',
        defaultPlaceholder: 'Ask a question...',
        defaultLeadPrompt: 'Want our team to follow up? Leave your name and email.',
        errName: 'Please enter your name.',
        errEmail: 'Please enter a valid email address.',
        errLeadFail: 'Unable to submit right now.',
        errReplyFail: 'Unable to reach assistant right now.'
      };
    }

    function render() {
      var cfg = state.config;
      var t = getCopy();
      var isLeft = cfg.position === 'bottom-left';
      var sideCss = isLeft ? 'left: 20px;' : 'right: 20px;';
      var rawAccent = String(cfg.accentColor || '').trim();
      var accent = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawAccent) ? rawAccent : '#DC2626';
      var isIconLauncher = cfg.launcherStyle !== 'pill';
      var logoUrl = resolveLogoUrl(cfg.launcherLogoUrl);
      var bottomPx = computeCornerBottom();
      state.resolvedBottom = bottomPx;

      var css = [
        ':host { all: initial; display: block !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Roboto, sans-serif; }',
        '* { box-sizing: border-box; }',
        '.pb-wrap { position: fixed; bottom: ' + bottomPx + 'px; ' + sideCss + ' z-index: 2147483647; display: flex; flex-direction: column; align-items: ' + (isLeft ? 'flex-start' : 'flex-end') + '; gap: 12px; transition: bottom 180ms ease; }',
        '.pb-launcher-pill { display: inline-flex; align-items: center; gap: 8px; height: 46px; padding: 0 18px; border-radius: 9999px; border: none; background: ' + accent + '; color: #ffffff; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.2); transition: transform 150ms ease; }',
        '.pb-launcher-pill:hover { transform: translateY(-1px); }',
        '.pb-launcher-icon { position: relative; width: 56px; height: 56px; padding: 7px; border-radius: 9999px; border: 2px solid ' + accent + '; background: #ffffff; color: #0f172a; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.22); transition: transform 150ms ease, box-shadow 150ms ease; }',
        '.pb-launcher-icon:hover { transform: translateY(-2px); box-shadow: 0 14px 30px rgba(15, 23, 42, 0.28); }',
        '.pb-launcher-logo { width: 100%; height: 100%; object-fit: contain; display: block; border-radius: 6px; }',
        '.pb-launcher-x { font-size: 22px; font-weight: 600; line-height: 1; color: ' + accent + '; }',
        '.pb-panel { width: 376px; max-width: calc(100vw - 32px); height: 540px; max-height: calc(100vh - ' + (bottomPx + 84) + 'px); background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 20px 45px rgba(15, 23, 42, 0.2); display: flex; flex-direction: column; overflow: hidden; }',
        '.pb-header { background: ' + accent + '; color: #ffffff; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }',
        '.pb-header-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }',
        '.pb-header-logo { height: 22px; width: auto; max-width: 56px; object-fit: contain; background: #ffffff; padding: 2px 4px; border-radius: 5px; display: block; }',
        '.pb-title { font-size: 14.5px; font-weight: 600; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
        '.pb-header-actions { display: flex; align-items: center; gap: 6px; shrink: 0; }',
        '.pb-hdr-btn { background: rgba(255,255,255,0.18); border: none; color: #ffffff; height: 28px; min-width: 28px; padding: 0 8px; border-radius: 7px; cursor: pointer; font-size: 12px; font-weight: 500; }',
        '.pb-hdr-btn:hover { background: rgba(255,255,255,0.28); }',
        '.pb-messages { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #f8fafc; }',
        '.pb-msg { max-width: 88%; padding: 10px 12px; border-radius: 12px; font-size: 13.5px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }',
        '.pb-msg-user { align-self: flex-end; background: ' + accent + '; color: #ffffff; ' + (t.isAr ? 'border-bottom-left-radius: 4px;' : 'border-bottom-right-radius: 4px;') + ' }',
        '.pb-msg-bot { align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid #e2e8f0; ' + (t.isAr ? 'border-bottom-right-radius: 4px;' : 'border-bottom-left-radius: 4px;') + ' }',
        '.pb-citations { margin-top: 8px; padding-top: 6px; border-top: 1px solid #f1f5f9; font-size: 11px; color: #64748b; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }',
        '.pb-cite-link { color: ' + accent + '; text-decoration: none; font-weight: 500; border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 6px; padding: 2px 6px; }',
        '.pb-cite-link:hover { text-decoration: underline; }',
        '.pb-suggestions { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }',
        '.pb-suggestion-card { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; text-decoration: none; color: #0f172a; font-size: 12px; }',
        '.pb-suggestion-card:hover { border-color: ' + accent + '; }',
        '.pb-suggestion-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
        '.pb-suggestion-price { color: ' + accent + '; font-weight: 600; white-space: nowrap; }',
        '.pb-starters { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 10px; background: #f8fafc; }',
        '.pb-starter { background: #ffffff; border: 1px solid #cbd5e1; color: #1e293b; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; text-align: ' + (t.isAr ? 'right' : 'left') + '; }',
        '.pb-starter:hover { border-color: ' + accent + '; color: ' + accent + '; }',
        '.pb-handoff-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: #fef2f2; border-top: 1px solid #fecaca; font-size: 11.5px; color: #991b1b; }',
        '.pb-handoff-btn { background: ' + accent + '; color: #ffffff; border: none; border-radius: 6px; padding: 4px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }',
        '.pb-lead-panel { padding: 12px 14px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 8px; }',
        '.pb-lead-title { font-size: 12.5px; font-weight: 600; color: #0f172a; display: flex; justify-content: space-between; align-items: center; }',
        '.pb-lead-close { background: none; border: none; color: #64748b; cursor: pointer; font-size: 14px; padding: 0 4px; }',
        '.pb-lead-input { width: 100%; border: 1px solid #cbd5e1; border-radius: 7px; padding: 7px 9px; font-size: 12.5px; color: #0f172a; background: #ffffff; }',
        '.pb-lead-err { font-size: 11.5px; color: #b91c1c; }',
        '.pb-lead-ok { padding: 9px 12px; background: #ecfdf5; border-top: 1px solid #a7f3d0; color: #065f46; font-size: 12px; font-weight: 500; }',
        '.pb-feedback { display: flex; align-items: center; justify-content: space-between; padding: 6px 12px; background: #ffffff; border-top: 1px solid #f1f5f9; font-size: 11.5px; color: #64748b; gap: 8px; }',
        '.pb-fb-btns { display: flex; gap: 6px; align-items: center; }',
        '.pb-fb-btn { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 3px 8px; font-size: 11px; cursor: pointer; color: #334155; }',
        '.pb-fb-btn.active { border-color: ' + accent + '; color: ' + accent + '; font-weight: 600; }',
        '.pb-contact-link { background: none; border: none; color: ' + accent + '; font-size: 11.5px; font-weight: 600; cursor: pointer; padding: 0; white-space: nowrap; }',
        '.pb-contact-link:hover { text-decoration: underline; }',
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
          citesHtml = '<div class="pb-citations"><span>' + escapeHtml(t.sources) + '</span>' + m.citations.map(function (c) {
            var safeUrl = toSafeHttpUrl(c.sourceUrl);
            if (safeUrl) {
              return '<a class="pb-cite-link" href="' + escapeHtml(safeUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(c.sourceTitle) + ' ↗</a>';
            }
            return '<span>' + escapeHtml(c.sourceTitle) + '</span>';
          }).join('') + '</div>';
        }
        var suggestionsHtml = '';
        if (m.suggestions && m.suggestions.length) {
          suggestionsHtml = '<div class="pb-suggestions">' + m.suggestions.map(function (s) {
            var safeUrl = toSafeHttpUrl(s.url);
            if (!safeUrl) return '';
            var priceHtml = s.price ? '<span class="pb-suggestion-price">' + escapeHtml(s.price) + '</span>' : '';
            return '<a class="pb-suggestion-card" href="' + escapeHtml(safeUrl) + '" target="_blank" rel="noopener noreferrer">' +
              '<span class="pb-suggestion-title">' + escapeHtml(s.title) + '</span>' + priceHtml + '</a>';
          }).join('') + '</div>';
        }
        return '<div class="' + cls + '" dir="auto">' + escapeHtml(m.content) + suggestionsHtml + citesHtml + '</div>';
      }).join('');

      if (state.loading) {
        messagesHtml += '<div class="pb-msg pb-msg-bot">' + escapeHtml(t.thinking) + '</div>';
      }

      var starterList = Array.isArray(cfg.starterQuestions) ? cfg.starterQuestions.slice() : [];
      if (t.isAr && starterList.length) {
        starterList = starterList.map(function (q) {
          var s = String(q || '').trim();
          if (/^What services or products do you offer\\??$/i.test(s)) {
            return 'ما هي المنتجات أو الخدمات التي تقدمونها؟';
          }
          if (/^How can I contact support\\??$/i.test(s)) {
            return 'كيف يمكنني التواصل مع فريق الدعم؟';
          }
          return s;
        });
      }

      var startersHtml = '';
      if (state.messages.length <= 1 && starterList.length) {
        startersHtml = '<div class="pb-starters">' + starterList.map(function (q, idx) {
          return '<button type="button" class="pb-starter" dir="auto" data-starter-idx="' + idx + '">' + escapeHtml(q) + '</button>';
        }).join('') + '</div>';
      }

      var handoffBannerHtml = '';
      if (cfg.enableLeadCapture !== false && state.leadPromptVisible && !state.showLeadForm && !state.leadSubmitted) {
        var promptCopy = t.isAr && /Want our team to follow up/i.test(cfg.leadPromptText || '')
          ? t.defaultLeadPrompt
          : (cfg.leadPromptText || t.defaultLeadPrompt);
        handoffBannerHtml = '<div class="pb-handoff-banner">' +
          '<span>' + escapeHtml(promptCopy) + '</span>' +
          '<button type="button" class="pb-handoff-btn" id="pb-open-lead">' + escapeHtml(t.leaveDetails) + '</button>' +
          '</div>';
      }

      var leadSubmittedHtml = '';
      if (state.leadSubmitted && state.showLeadForm === false) {
        leadSubmittedHtml = '<div class="pb-lead-ok">' + escapeHtml(t.leadSaved) + '</div>';
      }

      var leadFormHtml = '';
      if (cfg.enableLeadCapture !== false && state.showLeadForm) {
        leadFormHtml = '<form class="pb-lead-panel" id="pb-lead-form">' +
          '<div class="pb-lead-title"><span>' + escapeHtml(t.contactTitle) + '</span><button type="button" class="pb-lead-close" id="pb-close-lead" aria-label="' + escapeHtml(t.closeForm) + '">×</button></div>' +
          '<input type="text" class="pb-lead-input" id="pb-lead-name" placeholder="' + escapeHtml(t.namePh) + '" value="' + escapeHtml(state.leadDraft.name) + '" required />' +
          '<input type="email" class="pb-lead-input" id="pb-lead-email" placeholder="' + escapeHtml(t.emailPh) + '" value="' + escapeHtml(state.leadDraft.email) + '" required />' +
          '<input type="tel" class="pb-lead-input" id="pb-lead-phone" placeholder="' + escapeHtml(t.phonePh) + '" value="' + escapeHtml(state.leadDraft.phone) + '" />' +
          '<input type="text" class="pb-lead-input" id="pb-lead-note" placeholder="' + escapeHtml(t.notePh) + '" value="' + escapeHtml(state.leadDraft.note) + '" />' +
          (state.leadError ? '<div class="pb-lead-err">' + escapeHtml(state.leadError) + '</div>' : '') +
          '<button type="submit" class="pb-send" style="height:34px;" ' + (state.leadSubmitting ? 'disabled' : '') + '>' +
            escapeHtml(state.leadSubmitting ? t.sending : t.requestFollowUp) +
          '</button>' +
        '</form>';
      }

      var showFeedback = cfg.collectFeedback && state.sessionId && state.messages.length >= 2;
      var showContactBtn = cfg.enableLeadCapture !== false && !state.showLeadForm && !state.leadSubmitted;
      var utilityBarHtml = '';
      if (showFeedback || showContactBtn) {
        utilityBarHtml = '<div class="pb-feedback">' +
          (showFeedback
            ? '<div class="pb-fb-btns"><span>' + escapeHtml(t.helpful) + '</span>' +
              '<button type="button" class="pb-fb-btn ' + (state.feedbackSent === 'positive' ? 'active' : '') + '" data-fb="positive">' + escapeHtml(t.yes) + '</button>' +
              '<button type="button" class="pb-fb-btn ' + (state.feedbackSent === 'negative' ? 'active' : '') + '" data-fb="negative">' + escapeHtml(t.no) + '</button></div>'
            : '<span></span>') +
          (showContactBtn
            ? '<button type="button" class="pb-contact-link" id="pb-toggle-lead">' + escapeHtml(t.talkToHuman) + '</button>'
            : '') +
          '</div>';
      }

      var inputPlaceholder = t.isAr && (!cfg.placeholder || /^(Ask a question|Type your message)/i.test(cfg.placeholder))
        ? t.defaultPlaceholder
        : (cfg.placeholder || t.defaultPlaceholder);

      var panelHtml = state.open ? (
        '<div class="pb-panel" dir="' + t.dir + '" lang="' + t.lang + '" role="dialog" aria-label="' + escapeHtml(cfg.name) + '">' +
          '<div class="pb-header">' +
            '<div class="pb-header-brand">' +
              '<img class="pb-header-logo" src="' + escapeHtml(logoUrl) + '" alt="Brand" />' +
              '<div class="pb-title">' + escapeHtml(cfg.name) + '</div>' +
            '</div>' +
            '<div class="pb-header-actions">' +
              '<button type="button" class="pb-hdr-btn" id="pb-reset" title="' + escapeHtml(t.resetTitle) + '" aria-label="' + escapeHtml(t.resetTitle) + '">' + escapeHtml(t.reset) + '</button>' +
              '<button type="button" class="pb-hdr-btn pb-close" aria-label="' + escapeHtml(t.closeChat) + '">×</button>' +
            '</div>' +
          '</div>' +
          '<div class="pb-messages" id="pb-scroll">' + messagesHtml + '</div>' +
          startersHtml +
          handoffBannerHtml +
          leadSubmittedHtml +
          leadFormHtml +
          utilityBarHtml +
          '<form class="pb-form">' +
            '<input type="text" class="pb-input" placeholder="' + escapeHtml(inputPlaceholder) + '" />' +
            '<button type="submit" class="pb-send" ' + (state.loading ? 'disabled' : '') + '>' + escapeHtml(t.send) + '</button>' +
          '</form>' +
        '</div>'
      ) : '';

      var launcherHtml = isIconLauncher
        ? '<button type="button" class="pb-launcher-icon" aria-label="' + escapeHtml(cfg.launcherLabel || 'Open chat') + '" title="' + escapeHtml(cfg.launcherLabel || 'Chat with us') + '">' +
            (state.open
              ? '<span class="pb-launcher-x" aria-hidden="true">×</span>'
              : '<img class="pb-launcher-logo" src="' + escapeHtml(logoUrl) + '" alt="' + escapeHtml(cfg.launcherLabel || 'Chat') + '" />') +
          '</button>'
        : '<button type="button" class="pb-launcher-pill" dir="' + t.dir + '" aria-label="' + escapeHtml(cfg.launcherLabel) + '">' +
            '<span>' + escapeHtml(state.open ? t.closePill : cfg.launcherLabel) + '</span>' +
          '</button>';

      shadow.innerHTML = '<style>' + css + '</style><div class="pb-wrap">' + panelHtml + launcherHtml + '</div>';

      var launcher = shadow.querySelector('.pb-launcher-icon, .pb-launcher-pill');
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

      var resetBtn = shadow.getElementById('pb-reset');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          clearStoredState();
          state.sessionId = null;
          state.feedbackSent = null;
          state.leadSubmitted = false;
          state.showLeadForm = false;
          state.leadPromptVisible = false;
          state.leadError = '';
          var tReset = getCopy();
          var resetGreeting = tReset.isAr && (!cfg.greeting || /^Hi! I am /i.test(cfg.greeting))
            ? tReset.defaultGreeting
            : (cfg.greeting || tReset.defaultGreeting);
          state.messages = [{ role: 'assistant', content: resetGreeting }];
          saveStoredState(state);
          render();
        });
      }

      var openLeadBtns = [shadow.getElementById('pb-open-lead'), shadow.getElementById('pb-toggle-lead')];
      openLeadBtns.forEach(function (btn) {
        if (btn) {
          btn.addEventListener('click', function () {
            state.showLeadForm = true;
            state.leadError = '';
            render();
          });
        }
      });

      var closeLeadBtn = shadow.getElementById('pb-close-lead');
      if (closeLeadBtn) {
        closeLeadBtn.addEventListener('click', function () {
          state.showLeadForm = false;
          render();
        });
      }

      var leadForm = shadow.getElementById('pb-lead-form');
      if (leadForm) {
        var nameInput = shadow.getElementById('pb-lead-name');
        var emailInput = shadow.getElementById('pb-lead-email');
        var phoneInput = shadow.getElementById('pb-lead-phone');
        var noteInput = shadow.getElementById('pb-lead-note');
        if (nameInput) nameInput.addEventListener('input', function () { state.leadDraft.name = nameInput.value; });
        if (emailInput) emailInput.addEventListener('input', function () { state.leadDraft.email = emailInput.value; });
        if (phoneInput) phoneInput.addEventListener('input', function () { state.leadDraft.phone = phoneInput.value; });
        if (noteInput) noteInput.addEventListener('input', function () { state.leadDraft.note = noteInput.value; });
        leadForm.addEventListener('submit', function (e) {
          e.preventDefault();
          submitLead();
        });
      }

      var starterBtns = shadow.querySelectorAll('.pb-starter');
      starterBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var idx = Number(btn.getAttribute('data-starter-idx'));
          var q = starterList[idx];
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

    function submitLead() {
      var name = String(state.leadDraft.name || '').trim();
      var email = String(state.leadDraft.email || '').trim();
      var tLead = getCopy();
      if (name.length < 2) {
        state.leadError = tLead.errName;
        render();
        return;
      }
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
        state.leadError = tLead.errEmail;
        render();
        return;
      }
      state.leadSubmitting = true;
      state.leadError = '';
      render();

      fetch(origin + '/api/widget/' + encodeURIComponent(botId) + '/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: state.sessionId,
          name: name,
          email: email,
          phone: String(state.leadDraft.phone || '').trim(),
          note: String(state.leadDraft.note || '').trim(),
          pageUrl: window.location.href
        })
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Could not send contact details.');
            return data;
          });
        })
        .then(function () {
          state.leadSubmitted = true;
          state.showLeadForm = false;
          state.leadPromptVisible = false;
          state.leadDraft = { name: '', email: '', phone: '', note: '' };
          saveStoredState(state);
        })
        .catch(function (err) {
          state.leadError = err && err.message ? err.message : getCopy().errLeadFail;
        })
        .finally(function () {
          state.leadSubmitting = false;
          render();
        });
    }

    function sendFeedback(rating) {
      state.feedbackSent = rating;
      if (rating === 'negative' && state.config.enableLeadCapture !== false && !state.leadSubmitted) {
        state.leadPromptVisible = true;
      }
      saveStoredState(state);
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
      saveStoredState(state);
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
            citations: data.citations || [],
            suggestions: data.suggestions || []
          });
          if (data.needsFollowUp && state.config.enableLeadCapture !== false && !state.leadSubmitted) {
            state.leadPromptVisible = true;
          }
          saveStoredState(state);
        })
        .catch(function (err) {
          state.messages.push({
            role: 'assistant',
            content: err && err.message ? err.message : getCopy().errReplyFail
          });
          saveStoredState(state);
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
        }
        if (!state.messages || state.messages.length === 0) {
          var tInit = getCopy();
          var initGreeting = tInit.isAr && (!state.config.greeting || /^Hi! (I am |How can)/i.test(state.config.greeting))
            ? tInit.defaultGreeting
            : (state.config.greeting || tInit.defaultGreeting);
          state.messages = [{ role: 'assistant', content: initGreeting }];
          saveStoredState(state);
        }
        render();
      })
      .catch(function () {
        if (!state.messages || state.messages.length === 0) {
          state.messages = [{ role: 'assistant', content: state.config.greeting }];
        }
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
