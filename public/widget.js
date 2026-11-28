/* MARKDOWN_FORMATTER_START */
function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function sanitizeUrl(url) {
    const trimmed = String(url || '').trim();
    if (!trimmed) return null;

    if (/^mailto:/i.test(trimmed)) {
        const address = trimmed.slice(7);
        if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(address)) {
            return 'mailto:' + address;
        }
        return null;
    }

    if (/^tel:/i.test(trimmed)) {
        const phone = trimmed.replace(/^tel:/i, '').trim();
        if (/^\+?[0-9][0-9().\-\s]{5,}$/.test(phone)) {
            return 'tel:' + phone.replace(/[^+0-9]/g, '');
        }
        return null;
    }

    try {
        const parsed = new URL(trimmed, 'https://example.invalid');
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch {
        return null;
    }
    return null;
}

function isDownloadUrl(url) {
    try {
        const parsed = new URL(url);
        return /\.(pdf|docx?|xlsx?|pptx?|csv|zip|rar|7z|dmg|exe|msi|apk|pkg|tar|gz)$/i.test(parsed.pathname);
    } catch {
        return false;
    }
}

function applyInlineMarkdown(text) {
    let html = text;
    const emailLinks = [];
    const markdownLinks = [];
    const phoneLinks = [];
    const inlineCode = [];

    html = html.replace(/`([^`\n]+)`/g, (_, code) => {
        const placeholder = '\u0000INLINECODE' + inlineCode.length + '\u0000';
        inlineCode.push('<code>' + code + '</code>');
        return placeholder;
    });

    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
        const placeholder = '\u0000MARKDOWNLINK' + markdownLinks.length + '\u0000';
        if (/^reply:/i.test(url)) {
            try {
                const reply = decodeURIComponent(url.slice(6)).trim();
                if (!reply || reply.length > 500 || /[\r\n\u0000-\u001f]/.test(reply)) return label;
                markdownLinks.push('<button type="button" class="crm-ai-reply-action" data-reply="' + encodeURIComponent(reply) + '">' + label + '</button>');
                return placeholder;
            } catch {
                return label;
            }
        }
        const safeUrl = sanitizeUrl(url.replace(/&amp;/g, '&'));
        if (!safeUrl) return label;
        const contactAction = /^(mailto:|tel:)/.test(safeUrl) || isWhatsAppUrl(safeUrl);
        const actionAttributes = contactAction ? ' class="crm-ai-contact-action"' : '';
        const downloadAttributes = isDownloadUrl(safeUrl) ? ' download data-download-link="true"' : '';
        const targetAttributes = /^(tel:|mailto:)/.test(safeUrl) ? '' : ' target="_blank" rel="noopener noreferrer"';
        markdownLinks.push('<a href="' + escapeHtml(safeUrl) + '"' + actionAttributes + targetAttributes + downloadAttributes + '>' + label + '</a>');
        return placeholder;
    });

    html = html.replace(/https:\/\/(?:wa\.me|(?:api|web|chat)\.whatsapp\.com)\/[^\s<>]+/gi, (url) => {
        const safeUrl = sanitizeUrl(url.replace(/[.,;!?]+$/, '').replace(/&amp;/g, '&'));
        if (!safeUrl || !isWhatsAppUrl(safeUrl)) return url;
        const placeholder = '\u0000MARKDOWNLINK' + markdownLinks.length + '\u0000';
        markdownLinks.push('<a href="' + escapeHtml(safeUrl) + '" class="crm-ai-contact-action" target="_blank" rel="noopener noreferrer">' + escapeHtml(safeUrl) + '</a>');
        return placeholder + (url.match(/[.,;!?]+$/)?.[0] || '');
    });

    html = html.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, (email) => {
        const placeholder = '\u0000EMAILLINK' + emailLinks.length + '\u0000';
        emailLinks.push('<a class="crm-ai-contact-action" href="mailto:' + email + '">' + email + '</a>');
        return placeholder;
    });

    html = html.replace(/(?<![\w+])\+\d[\d().\- \t]*\d(?!\w)/g, (phone) => {
        const digits = phone.replace(/\D/g, '');
        if (digits.length < 7 || digits.length > 15) return phone;
        const safePhone = sanitizeUrl('tel:' + phone);
        if (!safePhone) return phone;
        const placeholder = '\u0000PHONELINK' + phoneLinks.length + '\u0000';
        phoneLinks.push('<a class="crm-ai-contact-action" href="' + safePhone + '">' + phone + '</a>');
        return placeholder;
    });

    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
    html = html.replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>');
    return html
        .replace(/\u0000EMAILLINK(\d+)\u0000/g, (_, index) => emailLinks[Number(index)] || '')
        .replace(/\u0000MARKDOWNLINK(\d+)\u0000/g, (_, index) => markdownLinks[Number(index)] || '')
        .replace(/\u0000PHONELINK(\d+)\u0000/g, (_, index) => phoneLinks[Number(index)] || '')
        .replace(/\u0000INLINECODE(\d+)\u0000/g, (_, index) => inlineCode[Number(index)] || '');
}

function isWhatsAppUrl(url) {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && ['wa.me', 'api.whatsapp.com', 'web.whatsapp.com', 'chat.whatsapp.com'].includes(parsed.hostname);
    } catch {
        return false;
    }
}

function messageDirection(text) {
    const source = String(text || '');

    for (const character of source) {
        if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(character)) {
            return 'rtl';
        }

        if (/[A-Za-z\u00C0-\u024F]/.test(character)) {
            return 'ltr';
        }
    }

    return 'ltr';
}

function formatMarkdown(text) {
    const source = String(text || '');
    if (!source.trim()) {
        return '';
    }

    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    let listType = null;
    let listItems = [];
    let inCodeBlock = false;
    let codeLines = [];

    function flushParagraph() {
        if (!paragraph.length) {
            return;
        }
        blocks.push('<p>' + applyInlineMarkdown(escapeHtml(paragraph.join('\n'))).replace(/\n/g, '<br>') + '</p>');
        paragraph = [];
    }

    function flushList() {
        if (!listType || !listItems.length) {
            listType = null;
            listItems = [];
            return;
        }
        const tag = listType === 'ol' ? 'ol' : 'ul';
        blocks.push(
            '<' +
                tag +
                '>' +
                listItems.map((item) => '<li>' + applyInlineMarkdown(escapeHtml(item)) + '</li>').join('') +
                '</' +
                tag +
                '>'
        );
        listType = null;
        listItems = [];
    }

    function flushCodeBlock() {
        if (!codeLines.length) {
            return;
        }
        blocks.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
        codeLines = [];
    }

    for (const line of lines) {
        const fence = line.match(/^```(\w*)?$/);
        if (fence) {
            flushParagraph();
            flushList();
            if (inCodeBlock) {
                flushCodeBlock();
                inCodeBlock = false;
            } else {
                inCodeBlock = true;
            }
            continue;
        }

        if (inCodeBlock) {
            codeLines.push(line);
            continue;
        }

        const trimmed = line.trim();
        if (!trimmed) {
            flushParagraph();
            flushList();
            continue;
        }

        const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (heading) {
            flushParagraph();
            flushList();
            const level = heading[1].length + 2;
            const tag = 'h' + Math.min(level, 6);
            blocks.push(
                '<' + tag + '>' + applyInlineMarkdown(escapeHtml(heading[2])) + '</' + tag + '>'
            );
            continue;
        }

        const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
        if (ordered) {
            flushParagraph();
            if (listType && listType !== 'ol') {
                flushList();
            }
            listType = 'ol';
            listItems.push(ordered[1]);
            continue;
        }

        const unordered = trimmed.match(/^[-*+]\s+(.+)$/);
        if (unordered) {
            flushParagraph();
            if (listType && listType !== 'ul') {
                flushList();
            }
            listType = 'ul';
            listItems.push(unordered[1]);
            continue;
        }

        const quote = trimmed.match(/^>\s?(.+)$/);
        if (quote) {
            flushParagraph();
            flushList();
            blocks.push('<blockquote>' + applyInlineMarkdown(escapeHtml(quote[1])) + '</blockquote>');
            continue;
        }

        flushList();
        paragraph.push(line);
    }

    flushParagraph();
    flushList();
    if (inCodeBlock) {
        flushCodeBlock();
    }

    return blocks.join('');
}
/* MARKDOWN_FORMATTER_END */

/* CONTACT_HELPERS_START */
function contactCopy(reason) {
    if (reason === 'start') {
        return {
            title: 'Start the conversation',
            hint: 'Share your details so our team can follow up if needed.',
            submit: 'Continue',
            privacy: 'We only use this to respond to your chat.',
        };
    }

    return {
        title: 'Stay in touch',
        hint: 'Leave your details and our team will follow up on this conversation.',
        submit: 'Send details',
        privacy: 'We only use this to respond to your chat.',
    };
}

function validateContactPayload(fields, required, payload) {
    const errors = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (const field of fields) {
        const key = field === 'name' ? 'visitor_name' : field === 'email' ? 'visitor_email' : 'visitor_phone';
        const raw = payload[key];
        const value = typeof raw === 'string' ? raw.trim() : '';

        if (required.includes(field) && !value) {
            const label = field === 'name' ? 'Name' : field === 'email' ? 'Email' : 'Phone';
            errors[key] = label + ' is required.';
            continue;
        }

        if (field === 'email' && value && !emailPattern.test(value)) {
            errors[key] = 'Enter a valid email address.';
        }
    }

    if (Object.keys(errors).length === 0) {
        const hasValue = fields.some((field) => {
            const key = field === 'name' ? 'visitor_name' : field === 'email' ? 'visitor_email' : 'visitor_phone';
            const value = payload[key];
            return typeof value === 'string' && value.trim() !== '';
        });

        if (!hasValue && fields.length) {
            errors._form = 'Please fill in at least one field.';
        }
    }

    return errors;
}

function mapContactFieldErrors(apiErrors) {
    const mapped = {};
    if (!apiErrors || typeof apiErrors !== 'object') {
        return mapped;
    }

    Object.keys(apiErrors).forEach((key) => {
        const messages = apiErrors[key];
        if (Array.isArray(messages) && messages[0]) {
            mapped[key] = String(messages[0]);
        }
    });

    return mapped;
}
/* CONTACT_HELPERS_END */

/* PROMPT_HELPERS_START */
const DEFAULT_SUGGESTED_PROMPTS = [
    'How do I get started?',
    'What can you help with?',
    'Contact support',
];

function parseSuggestedPrompts(value) {
    if (Array.isArray(value)) {
        return normalizeSuggestedPrompts(value);
    }

    if (typeof value === 'string' && value.trim()) {
        try {
            const parsed = JSON.parse(value);
            if (Array.isArray(parsed)) {
                return normalizeSuggestedPrompts(parsed);
            }
        } catch {
            return [];
        }
    }

    return [];
}

function normalizeSuggestedPrompts(prompts) {
    if (!Array.isArray(prompts)) {
        return [];
    }

    const result = [];

    for (const item of prompts) {
        if (typeof item !== 'string') {
            continue;
        }

        const trimmed = item.trim();

        if (!trimmed) {
            continue;
        }

        result.push(trimmed.slice(0, 80));

        if (result.length >= 4) {
            break;
        }
    }

    return result;
}

function resolvedSuggestedPrompts(configPrompts) {
    const custom = normalizeSuggestedPrompts(configPrompts);

    return custom.length ? custom : DEFAULT_SUGGESTED_PROMPTS.slice();
}

function titleInitial(title) {
    const trimmed = String(title || '').trim();

    if (!trimmed) {
        return 'S';
    }

    const match = trimmed.match(/[A-Za-z0-9]/);

    return match ? match[0].toUpperCase() : 'S';
}

function setAvatarContent(element, avatarUrl, fallback, initialClass = '') {
    const safeUrl = sanitizeUrl(avatarUrl);
    element.replaceChildren();

    if (safeUrl && !safeUrl.startsWith('tel:')) {
        const image = document.createElement('img');
        image.src = safeUrl;
        image.alt = '';
        image.className = 'crm-ai-avatar-image';
        element.appendChild(image);
        return;
    }

    const initial = document.createElement('span');
    initial.className = initialClass;
    initial.textContent = fallback;
    element.appendChild(initial);
}
/* PROMPT_HELPERS_END */

/* CATALOG_HELPERS_START */
function catalogWebUrl(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
    try {
        const parsed = new URL(value);
        if (parsed.username || parsed.password) return null;
        return parsed.href;
    } catch { return null; }
}

function catalogMarkup(catalogs, labels = {}, message = '') {
    const normalizeNotice = (value) => String(value).replace(/\s+/g, ' ').trim().toLocaleLowerCase();
    const shownNotices = new Set();
    return catalogs.slice(0, 3).filter((catalog) => catalog?.type === 'catalog' && Array.isArray(catalog.items)).map((catalog) => {
        const title = typeof catalog.title === 'string' ? '<p class="crm-ai-catalog-title">' + escapeHtml(catalog.title) + '</p>' : '';
        const items = catalog.items.slice(0, 12).filter((item) => typeof item?.title === 'string').map((item) => {
            const image = catalogWebUrl(item.image_url);
            const url = catalogWebUrl(item.url);
            const text = (key, tag, css) => typeof item[key] === 'string' ? '<' + tag + ' class="' + css + '">' + escapeHtml(item[key]) + '</' + tag + '>' : '';
            const attributes = item.attributes && typeof item.attributes === 'object' ? Object.entries(item.attributes).slice(0, 6).filter(([label, value]) => typeof value === 'string').map(([label, value]) => '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>').join('') : '';
            const actions = Array.isArray(item.actions) ? item.actions.slice(0, 3).filter((action) => action?.type === 'reply' && typeof action.label === 'string' && typeof action.message === 'string' && action.message.trim() && action.message.length <= 500).map((action) => '<button type="button" class="crm-ai-reply-action" data-reply="' + encodeURIComponent(action.message) + '">' + escapeHtml(action.label) + '</button>').join('') : '';
            const details = text('description', 'p', 'crm-ai-catalog-description') + (attributes ? '<dl class="crm-ai-catalog-attributes">' + attributes + '</dl>' : '');
            const link = url ? '<a class="crm-ai-catalog-link" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(typeof item.button_label === 'string' ? item.button_label : (labels.view || 'View item')) + '</a>' : '';
            return '<article class="crm-ai-catalog-card" dir="auto">'
                + '<div class="crm-ai-catalog-overview">'
                + (image ? '<img class="crm-ai-catalog-image" src="' + escapeHtml(image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '')
                + '<div class="crm-ai-catalog-details">' + text('title', 'h4', 'crm-ai-catalog-item-title')
                + text('subtitle', 'p', 'crm-ai-catalog-subtitle') + text('price', 'p', 'crm-ai-catalog-price') + '</div></div>'
                + (details ? '<div class="crm-ai-catalog-expanded">' + details + '</div>' : '')
                + (actions || link ? '<div class="crm-ai-catalog-actions">' + actions + link + '</div>' : '') + '</article>';
        }).join('');
        const notice = typeof catalog.notice === 'string' ? catalog.notice.trim() : '';
        const normalizedNotice = normalizeNotice(notice);
        const showNotice = notice && !normalizeNotice(message).includes(normalizedNotice) && !shownNotices.has(normalizedNotice);
        shownNotices.add(normalizedNotice);
        return '<section class="crm-ai-catalog">' + title + '<div class="crm-ai-catalog-grid">' + items + '</div>' + (showNotice ? '<p class="crm-ai-catalog-notice">' + escapeHtml(notice) + '</p>' : '') + '</section>';
    }).join('');
}
/* CATALOG_HELPERS_END */

/* LOCALIZATION_HELPERS_START */
function widgetLanguageFlag(locale) {
    return { en: '🇬🇧', fa: '🇮🇷', ar: '🇸🇦', it: '🇮🇹', es: '🇪🇸', tr: '🇹🇷' }[String(locale).split('-')[0]] || '🌐';
}

function createWidgetLocalization(initial) {
    let settings = initial || { locale: 'en', direction: 'ltr', translations: {} };

    return {
        set(next) { settings = next || settings; },
        locale() { return settings.locale || 'en'; },
        direction() { return settings.direction === 'rtl' ? 'rtl' : 'ltr'; },
        languages() {
            return (settings.available_languages || []).filter((language) =>
                !settings.enabled_locales || settings.enabled_locales.includes(language.code));
        },
        translate(key) {
            return Object.hasOwn(settings.translations || {}, key) ? settings.translations[key] : key;
        },
    };
}
function preferredWidgetLocale(script, state, localization) {
    const normalize = (value) => typeof value === 'string' ? value.trim().replace(/_/g, '-').toLowerCase() : '';
    const hostLocale = normalize(script?.dataset?.locale) || normalize(document.documentElement.lang);
    const candidates = [hostLocale, state.locale, ...(hostLocale ? [] : (navigator.languages || [navigator.language]))];
    const enabled = localization?.enabled_locales;
    for (const candidate of candidates) {
        const locale = normalize(candidate);
        if (!locale) continue;
        if (!enabled) return locale.split('-')[0];
        const match = enabled.find((code) => code.toLowerCase() === locale)
            || enabled.find((code) => code.toLowerCase() === locale.split('-')[0]);
        if (match) return match;
        if (candidate === hostLocale) return undefined;
    }
}
/* LOCALIZATION_HELPERS_END */

function widgetSessionExpired(state, now = Date.now()) {
    return Boolean(state.conversation_id) && (!Number.isFinite(state.last_activity_at)
        || now - state.last_activity_at >= 30 * 60 * 1000);
}

function loadWidgetSession(storageKey) {
    const parse = (value) => {
        try {
            const parsed = JSON.parse(value || '{}');
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            return {};
        }
    };
    const legacy = parse(localStorage.getItem(storageKey));
    const state = parse(sessionStorage.getItem(storageKey));
    state.visitor_id = state.visitor_id || legacy.visitor_id || crypto.randomUUID();
    state.locale = state.locale || legacy.locale;
    // Keep only browser preferences outside this tab's session.
    localStorage.setItem(storageKey, JSON.stringify({ visitor_id: state.visitor_id, locale: state.locale }));
    if (widgetSessionExpired(state)) {
        for (const key of ['conversation_id', 'conversation_token', 'welcome_message', 'has_contact', 'last_activity_at']) {
            delete state[key];
        }
    }
    return state;
}

(function () {
    const serverBootstrap = /* __COREBOT_BOOTSTRAP__ */ null;
    const widgetLocalization = createWidgetLocalization(serverBootstrap?.localization);
    const t = (key) => widgetLocalization.translate(key);
    const script = document.currentScript;
    const botKey = serverBootstrap?.bot_key || (script && script.dataset.botKey);
    if (!botKey) return;

    const apiBase = serverBootstrap?.api_base || resolveApiBase(script);
    const storageKey = 'crm_ai_bot_' + botKey;
    const state = loadWidgetSession(storageKey);
    const initialPreferredLocale = preferredWidgetLocale(script, state, serverBootstrap?.localization);
    let identityRevision = 0;
    let identityProvider = (window.CorebotSettings?.[botKey] || window.CorebotSettings)?.identityToken || null;
    window.Corebot = window.Corebot || {};
    window.Corebot[botKey] = {
        async setIdentity(provider) {
            identityRevision++;
            resetConversation(state.conversation_id);
            identityProvider = provider;
            state.visitor_id = crypto.randomUUID();
            delete state.identity_subject;
            sessionStorage.setItem(storageKey, JSON.stringify(state));
            if (isOpen) await startConversation();
        },
    };
    let configRequestSequence = 0;
    let isChangingLanguage = false;
    let latestManualMessageId = 0;
    let manualMessagePolling = null;
    let manualMessageRequestRunning = false;

    // Conversations created before session-token protection cannot safely be resumed.
    if (state.conversation_id && !state.conversation_token) {
        delete state.conversation_id;
        delete state.welcome_message;
    }

    state.visitor_id = state.visitor_id || crypto.randomUUID();
    sessionStorage.setItem(storageKey, JSON.stringify(state));

    const DEFAULT_CONFIG = {
        title: 'Support',
        subtitle: 'We typically reply instantly',
        avatar_url: '',
        primary_color: '#111827',
        accent_color: '#2563eb',
        background_color: '#f3f4f6',
        surface_color: '#ffffff',
        text_color: '#111827',
        position: 'bottom-right',
        offset_x: 16,
        offset_y: 16,
        border_radius: 16,
        panel_width: 400,
        launcher_size: 56,
        send_button_label: 'Send',
        input_placeholder: 'Type your message…',
        launcher_icon: 'chat',
        launcher_label: "We're here to help",
        initial_open: false,
        suggested_prompts: [],
    };

    let config = mergeConfig(DEFAULT_CONFIG, serverBootstrap?.widget || {});
    let contactConfig = {
        fields: ['name', 'email'],
        required: ['email'],
        has_contact: Boolean(state.has_contact),
        collect_on_start: false,
        reason: null,
        countryCode: null,
    };
    let contactErrors = {};
    let isOpen = false;
    let initialOpenApplied = false;
    let isLoading = false;
    let isStarting = false;
    let notificationAudioContext = null;
    let followingLatestMessages = true;
    let hasUnreadMessages = false;

    const LAUNCHER_ICONS = {
        chat: '<path d="M21 15a4 4 0 0 1-4 4H8l-5 3v-3a4 4 0 0 1-2-3V7a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4Z"/><path d="M8 9h8M8 13h5"/>',
        help: '<circle cx="12" cy="12" r="10"/><path d="M9.6 9a2.6 2.6 0 1 1 4 2.2c-1 .7-1.6 1.3-1.6 2.8M12 17h.01"/>',
        support: '<path d="M4 13v-2a8 8 0 0 1 16 0v2"/><path d="M4 12H3a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h3v-7H4ZM20 12h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3v-7h2Z"/><path d="M18 19c-.5 2.5-2.5 3.5-5 3.5h-1.5"/>',
        assistant: '<path d="m12 2 1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5Z"/><path d="m19 13 1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM5 14l.8 2.2L8 17l-2.2.8L5 20l-.8-2.2L2 17l2.2-.8Z"/>',
    };

    const root = document.createElement('div');
    root.innerHTML = buildMarkup();
    document.body.appendChild(root);

    const crmRoot = root.querySelector('.crm-ai-root');
    const button = root.querySelector('.crm-ai-btn');
    const iconChat = root.querySelector('.crm-ai-icon-chat');
    const iconClose = root.querySelector('.crm-ai-icon-close');
    const panel = root.querySelector('.crm-ai-panel');
    const closeBtn = root.querySelector('.crm-ai-close');
    const languageSelect = root.querySelector('.crm-ai-language');
    const headTitle = root.querySelector('.crm-ai-head-title');
    const headSub = root.querySelector('.crm-ai-head-sub');
    const headAvatar = root.querySelector('.crm-ai-head-avatar');
    const messages = root.querySelector('.crm-ai-msgs');
    const form = root.querySelector('.crm-ai-form');
    const input = form.querySelector('input');
    const sendBtn = form.querySelector('.crm-ai-send');
    const contact = root.querySelector('.crm-ai-contact');
    const launcherLabel = root.querySelector('.crm-ai-launcher-label');
    const launcherBadge = root.querySelector('.crm-ai-launcher-badge');
    const newMessagesButton = root.querySelector('.crm-ai-new-messages');
    const isMobile = () => window.matchMedia('(max-width: 480px)').matches;
    const messageResizeObserver = typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => scrollToBottom(false, false))
        : null;
    messageResizeObserver?.observe(messages);

    renderContactForm({});

    applyConfig(config);

    if (serverBootstrap) {
        applyRemoteConfig({ ...serverBootstrap, defer_initial_open: Boolean(initialPreferredLocale) });
    }
    loadRemoteConfig(initialPreferredLocale).then(applyRemoteConfig);

    const hostLanguageObserver = new MutationObserver(() => {
        delete state.locale;
        sessionStorage.setItem(storageKey, JSON.stringify(state));
        loadRemoteConfig(preferredWidgetLocale(script, state, serverBootstrap?.localization)).then(applyRemoteConfig);
    });
    hostLanguageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    if (script) hostLanguageObserver.observe(script, { attributes: true, attributeFilter: ['data-locale'] });

    languageSelect.addEventListener('change', async () => {
        if (isLoading || isStarting || isChangingLanguage) return;
        isChangingLanguage = true;
        languageSelect.disabled = true;
        try {
            const remote = await loadRemoteConfig(languageSelect.value);
            if (remote?.localization) {
                state.locale = remote.localization.locale;
                applyRemoteConfig(remote);
            }
            languageSelect.value = widgetLocalization.locale();
        } finally {
            isChangingLanguage = false;
            updateChatAvailability();
        }
    });

    button.addEventListener('click', () => togglePanel());
    button.addEventListener('pointerdown', unlockNotificationSound, { once: true });
    closeBtn.addEventListener('click', () => togglePanel(false));
    messages.addEventListener('click', handleReplyActionClick);

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            togglePanel(false);
        }
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (isLoading || isStarting) return;

        const text = input.value.trim();
        if (!text) return;
        if (widgetSessionExpired(state)) resetConversation(state.conversation_id);

        for (let attempt = 0; attempt < 2; attempt++) {
            if (!state.conversation_id || !state.conversation_token) {
                await startConversation();
                if (!state.conversation_id) return;
            }

            state.last_activity_at = Date.now();
            sessionStorage.setItem(storageKey, JSON.stringify(state));
            input.value = '';
            messages.querySelectorAll('[data-reply]').forEach((action) => {
                action.dataset.expired = 'true';
                action.disabled = true;
            });
            hideSuggestedPrompts();
            add('user', text);
            scrollToBottom(true);

            const assistant = add('assistant', '', { loading: true });
            setLoading(true);

            const messageConversationId = state.conversation_id;
            const messageIdentityRevision = identityRevision;
            try {
                try {
                    await streamMessage(text, assistant);
                } catch (error) {
                    if (messageIdentityRevision !== identityRevision || (!error.conversationReset && messageConversationId !== state.conversation_id)) throw identityChangedError();
                    if (error.conversationReset || error.authenticationRejected) throw error;
                    const res = await post('/message', { conversation_id: state.conversation_id, message: text, page: pageContext() });
                    if (res.human_support) {
                        applySupportMode('human');
                        showHumanSupportAcknowledgement(assistant);
                    } else {
                        setBubbleText(assistant, res.message);
                        renderCatalogs(assistant, res.catalogs);
                    }
                    if (shouldPromptContact(res)) showContact('fallback');
                }
                return;
            } catch (error) {
                if (error.conversationReset) {
                    input.value = text;
                    if (error.identityChanged) {
                        add('assistant', t('Your account changed. Please send your message again.'));
                    } else if (attempt === 0) {
                        continue;
                    }
                } else {
                    setBubbleText(assistant, error.authenticationRejected
                        ? t('Your session could not be verified. Please sign in again or refresh the page.')
                        : t("Support is unavailable right now. Please try again later."));
                }
                return;
            } finally {
                setLoading(false);
            }
        }
    });

    contact.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (isLoading || contactConfig.has_contact) return;

        const payload = Object.fromEntries(new FormData(contact).entries());
        const country = contact.querySelector('[name="visitor_phone_country"]');
        if (country && payload.visitor_phone) {
            const dial = country.selectedOptions[0]?.dataset.dial || '';
            payload.visitor_phone = dial + String(payload.visitor_phone).replace(/^\+|\D/g, '');
            payload.country_code = country.value;
        }
        contactErrors = validateContactPayload(contactConfig.fields, contactConfig.required, payload);

        if (Object.keys(contactErrors).length) {
            renderContactForm(getContactFormValues());
            return;
        }

        setContactSubmitting(true);

        try {
            await post('/contact', { conversation_id: state.conversation_id, ...payload });
            completeContactSubmission();
        } catch (error) {
            if (error.conversationReset) return;
            const apiErrors = mapContactFieldErrors(error && error.data && error.data.errors);
            contactErrors = Object.keys(apiErrors).length
                ? apiErrors
                : { _form: t("Could not save your details. Please try again.") };
            renderContactForm(getContactFormValues());
        } finally {
            setContactSubmitting(false);
        }
    });

    contact.addEventListener('click', (event) => {
        if (event.target.closest('[data-contact-back]')) {
            hideContact();
            return;
        }
        const skip = event.target.closest('[data-contact-skip]');
        if (!skip || contactConfig.required.length) return;
        hideContact();
    });

    newMessagesButton.addEventListener('click', () => scrollToBottom(true));
    messages.addEventListener('scroll', updateNewMessagesButton);

    function applyInitialOpen() {
        if (initialOpenApplied || !config.initial_open) return;
        initialOpenApplied = true;
        togglePanel(true);
    }

    async function togglePanel(forceOpen) {
        const next = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;
        if (next === isOpen) return;

        isOpen = next;
        panel.classList.toggle('is-open', isOpen);
        button.classList.toggle('is-open', isOpen);
        button.classList.toggle('is-hidden', isOpen && isMobile());
        launcherLabel.classList.toggle('is-hidden', isOpen);
        button.setAttribute('aria-expanded', String(isOpen));
        button.setAttribute('aria-label', t(isOpen ? 'Close chat' : 'Open support chat'));

        if (isOpen) {
            if (widgetSessionExpired(state)) resetConversation(state.conversation_id);
            clearUnreadNotification();
            ensureInitialContent();

            if (!state.conversation_id || !state.conversation_token) {
                await startConversation();
            } else {
                startManualMessagePolling();
            }

            requestAnimationFrame(() => input.focus());
        } else {
            button.focus();
        }
    }

    function hasMessages() {
        return messages.querySelector('.crm-ai-msg') !== null;
    }

    function welcomeText() {
        return (
            state.welcome_message ||
            config.welcome_message ||
            t('Hi! How can I help you today?')
        );
    }

    function ensureInitialContent() {
        if (hasMessages()) return;

        showWelcomeMessage();
    }

    function showWelcomeMessage(text) {
        messageResizeObserver?.disconnect();
        messageResizeObserver?.observe(messages);
        messages.innerHTML = '';
        followingLatestMessages = true;
        hasUnreadMessages = false;
        add('assistant', text || welcomeText()).dataset.welcome = 'true';
        renderSuggestedPrompts();
    }

    function showConnectingState() {
        messages.innerHTML = `
            <div class="crm-ai-starting">
                <span class="crm-ai-typing" aria-hidden="true"><span></span><span></span><span></span></span>
                ${escapeHtml(t("Connecting…"))}
            </div>`;
    }

    async function startConversation() {
        if (isStarting) return;
        isStarting = true;
        setLoading(true);

        if (!hasMessages()) {
            showWelcomeMessage();
        }
        let restartForIdentity = false;

        try {
            const res = await post('/start', startPayload());
            state.conversation_id = res.conversation_id;
            state.conversation_token = res.conversation_token;
            state.last_activity_at = Date.now();
            state.welcome_message = res.welcome_message || welcomeText();
            applyLocalization(res.localization);
            applyContactConfig(res);
            sessionStorage.setItem(storageKey, JSON.stringify(state));
            startManualMessagePolling();

            if (res.widget) {
                config = mergeConfig(config, res.widget);
                applyConfig(config);
            }

            showWelcomeMessage(state.welcome_message);

            if (res.collect_contact_on_start && !contactConfig.has_contact && contactConfig.fields.length) {
                showContact('start');
            }
        } catch (error) {
            restartForIdentity = Boolean(error.conversationReset);
            showWelcomeMessage(t("Unable to start chat. Please refresh and try again."));
            state.conversation_id = null;
            delete state.conversation_token;
            delete state.welcome_message;
            sessionStorage.setItem(storageKey, JSON.stringify(state));
        } finally {
            isStarting = false;
            setLoading(false);
            if (restartForIdentity && isOpen) await startConversation();
        }
    }

    async function loadRemoteConfig(preferredLocale) {
        const requestSequence = ++configRequestSequence;
        try {
            const url = apiBase + '/widget-config?bot_public_key=' + encodeURIComponent(botKey)
                + (preferredLocale ? '&locale=' + encodeURIComponent(preferredLocale) : '');
            const response = await fetch(url, { headers: { Accept: 'application/json' } });
            if (!response.ok) return {};
            const remote = await response.json();
            return requestSequence === configRequestSequence ? remote : null;
        } catch {
            return {};
        }
    }

    function applyLocalization(localization) {
        if (!localization) return;
        widgetLocalization.set(localization);
        if (state.locale) state.locale = widgetLocalization.locale();
        sessionStorage.setItem(storageKey, JSON.stringify(state));
        crmRoot.lang = widgetLocalization.locale();
        crmRoot.dir = widgetLocalization.direction();
        const languages = widgetLocalization.languages();
        languageSelect.replaceChildren();
        languages.forEach((language) => {
            const option = document.createElement('option');
            option.value = language.code;
            option.lang = language.code;
            option.textContent = widgetLanguageFlag(language.code) + ' ' + language.native_name;
            languageSelect.appendChild(option);
        });
        languageSelect.value = widgetLocalization.locale();
        languageSelect.hidden = languages.length < 2;
        languageSelect.parentElement.hidden = languages.length < 2;
        languageSelect.parentElement.dataset.flag = widgetLanguageFlag(widgetLocalization.locale());
        languageSelect.title = languages.find((language) => language.code === widgetLocalization.locale())?.native_name || widgetLocalization.locale();
        button.setAttribute('aria-label', t(isOpen ? 'Close chat' : 'Open support chat'));
        crmRoot.querySelectorAll('[data-i18n]').forEach((element) => {
            element.textContent = t(element.dataset.i18n);
        });
        crmRoot.querySelectorAll('[data-i18n-aria-label]').forEach((element) => {
            element.setAttribute('aria-label', t(element.dataset.i18nAriaLabel));
        });
    }

    function applyRemoteConfig(remote) {
        if (!remote) return;
        applyLocalization(remote.localization);
        config = mergeConfig(config, remote.widget || {});
        applyConfig(config);
        applyRemoteContactConfig(remote);

        if (config.welcome_message) {
            state.welcome_message = config.welcome_message;
            sessionStorage.setItem(storageKey, JSON.stringify(state));
        }

        const welcome = messages.querySelector('[data-welcome]');
        if (welcome && !hasUserMessages()) {
            setBubbleText(welcome, welcomeText());
            renderSuggestedPrompts();
        }
        if (!remote.defer_initial_open) applyInitialOpen();
        crmRoot.dataset.configReady = 'true';
    }

    function applyRemoteContactConfig(remote) {
        if (!remote || typeof remote !== 'object') return;

        if (Array.isArray(remote.contact_fields)) {
            contactConfig.fields = remote.contact_fields;
        }
        if (Array.isArray(remote.contact_required)) {
            contactConfig.required = remote.contact_required;
        }
        if (typeof remote.collect_contact_on_start === 'boolean') {
            contactConfig.collect_on_start = remote.collect_contact_on_start;
        }

        renderContactForm(getContactFormValues());
    }

    function resetConversation(conversationId) {
        if (!conversationId || state.conversation_id !== conversationId) return false;

        window.clearInterval(manualMessagePolling);
        manualMessagePolling = null;
        latestManualMessageId = 0;
        delete state.conversation_id;
        delete state.conversation_token;
        delete state.last_activity_at;
        delete state.welcome_message;
        delete state.has_contact;
        contactConfig.has_contact = false;
        contactConfig.countryCode = null;
        sessionStorage.setItem(storageKey, JSON.stringify(state));
        hideContact();
        renderContactForm({});
        applySupportMode('ai');
        clearUnreadNotification();
        showWelcomeMessage();
        return true;
    }

    async function currentIdentityToken() {
        const revision = identityRevision;
        const value = typeof identityProvider === 'function' ? await identityProvider() : identityProvider;
        if (revision !== identityRevision) throw identityChangedError();
        if (value != null && typeof value !== 'string') throw new Error('Identity provider must return a token or null');
        const token = value || null;
        let subject = null;
        if (token) {
            const part = token.split('.')[1];
            const bytes = Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
            const claims = JSON.parse(new TextDecoder().decode(bytes));
            if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('Invalid identity token');
            subject = claims.sub;
        }
        if ((state.identity_subject || null) !== subject) {
            identityRevision++;
            resetConversation(state.conversation_id);
            state.visitor_id = crypto.randomUUID();
            state.identity_subject = subject;
            sessionStorage.setItem(storageKey, JSON.stringify(state));
        }
        return token;
    }

    function identityChangedError() {
        const error = new Error('The logged-in user changed. Please send your message again.');
        error.conversationReset = true;
        error.identityChanged = true;
        return error;
    }

    async function post(path, body) {
        const identityToken = await currentIdentityToken();
        const revision = identityRevision;
        if (body.conversation_id && body.conversation_id !== state.conversation_id) throw identityChangedError();
        const response = await fetch(apiBase + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ bot_public_key: botKey, conversation_token: state.conversation_token, locale: widgetLocalization.locale(), ...body, identity_token: identityToken }),
        });

        if (revision !== identityRevision) throw identityChangedError();
        if (!response.ok) {
            const error = new Error('Request failed');
            error.status = response.status;
            error.authenticationRejected = [401, 403, 422].includes(response.status);
            error.conversationReset = response.status === 404 && Boolean(body.conversation_id);
            if (error.conversationReset) resetConversation(body.conversation_id);
            try {
                error.data = await response.json();
            } catch {
                error.data = null;
            }
            throw error;
        }

        const result = await response.json();
        if (revision !== identityRevision) throw identityChangedError();
        return result;
    }

    function startManualMessagePolling() {
        if (manualMessagePolling || !state.conversation_id || !state.conversation_token) return;

        pollManualMessages();
        manualMessagePolling = window.setInterval(pollManualMessages, 5000);
    }

    async function pollManualMessages() {
        if (!state.conversation_id || !state.conversation_token || manualMessageRequestRunning) return;
        manualMessageRequestRunning = true;
        const conversationId = state.conversation_id;

        try {
            const response = await post('/manual-messages', {
                conversation_id: conversationId,
                after_id: latestManualMessageId,
            });

            if (state.conversation_id !== conversationId) return;
            applySupportMode(response.support_mode);
            (response.messages || []).forEach((message) => {
                if (message.id <= latestManualMessageId) return;
                latestManualMessageId = Math.max(latestManualMessageId, message.id);
                add('assistant', message.content);
                if (!isOpen) {
                    showUnreadNotification();
                }
            });
        } catch {
            return;
        } finally {
            manualMessageRequestRunning = false;
        }
    }

    function applySupportMode(mode) {
        if (!mode) return;
        const subtitle = crmRoot.querySelector('.crm-ai-head-sub');
        if (subtitle) subtitle.textContent = mode === 'human' ? t('You are connected to our support team') : t(config.subtitle);
    }

    function showHumanSupportAcknowledgement(node) {
        setBubbleText(node, t('Your message has been sent to our support team. Replies will appear here.'));
    }

    async function streamMessage(text, node) {
        const conversationId = state.conversation_id;
        const identityToken = await currentIdentityToken();
        if (conversationId !== state.conversation_id) throw identityChangedError();
        const response = await fetch(apiBase + '/message/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
            body: JSON.stringify({
                bot_public_key: botKey,
                identity_token: identityToken,
                conversation_token: state.conversation_token,
                conversation_id: conversationId,
                locale: widgetLocalization.locale(),
                message: text,
                page: pageContext(),
            }),
        });

        if (!response.ok || !response.body) {
            const error = new Error('Stream failed');
            error.status = response.status;
            error.authenticationRejected = [401, 403, 422].includes(response.status);
            error.conversationReset = response.status === 404 && Boolean(conversationId);
            if (error.conversationReset) resetConversation(conversationId);
            throw error;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let hasContent = false;
        let humanSupport = false;
        let pendingDelta = '';
        let catalogs = [];
        let renderFrame = null;

        const flushPendingDelta = () => {
            renderFrame = null;
            if (!pendingDelta) return;
            appendStreamingBubbleText(node, pendingDelta);
            pendingDelta = '';
            scrollToBottom();
        };

        while (true) {
            const { value, done } = await reader.read();
            if (conversationId !== state.conversation_id) {
                await reader.cancel();
                throw identityChangedError();
            }
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split('\n\n');
            buffer = events.pop() || '';

            for (const event of events) {
                const line = event.split('\n').find((item) => item.startsWith('data: '));
                if (!line) continue;

                const payload = JSON.parse(line.slice(6));
                if (payload.type === 'text_delta') {
                    if (!hasContent) {
                        clearLoading(node);
                        hasContent = true;
                    }
                    pendingDelta += payload.delta;
                    if (renderFrame === null) {
                        renderFrame = requestAnimationFrame(flushPendingDelta);
                    }
                }

                if (payload.type === 'meta' && Array.isArray(payload.catalogs)) catalogs = payload.catalogs;
                if (payload.type === 'meta' && payload.human_support) {
                    humanSupport = true;
                    applySupportMode('human');
                }
                if (payload.type === 'meta' && shouldPromptContact(payload)) {
                    showContact('fallback');
                }
                if (payload.type === 'meta' && payload.chat_message_id) {
                    attachFeedback(node, payload.chat_message_id);
                }
            }
        }

        if (renderFrame !== null) {
            cancelAnimationFrame(renderFrame);
        }
        flushPendingDelta();

        if (hasContent) {
            setBubbleText(node, getBubble(node)?.dataset.rawText || '');
        }

        renderCatalogs(node, catalogs);

        if (humanSupport && !hasContent) {
            showHumanSupportAcknowledgement(node);
        } else if (!hasContent) {
            setBubbleText(node, t("Sorry, I could not generate a response."));
        }
    }

    function applyConfig(next) {
        const border = clamp(Number(next.border_radius), 0, 32);
        const launcher = clamp(Number(next.launcher_size), 44, 72);
        const panelWidth = clamp(Number(next.panel_width), 320, 480);
        const offsetX = clamp(Number(next.offset_x), 0, 80);
        const offsetY = clamp(Number(next.offset_y), 0, 80);
        const position = ['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(next.position)
            ? next.position
            : 'bottom-right';

        crmRoot.dataset.position = position;
        crmRoot.style.setProperty('--crm-primary', next.primary_color);
        crmRoot.style.setProperty('--crm-accent', next.accent_color);
        crmRoot.style.setProperty('--crm-bg', next.background_color);
        crmRoot.style.setProperty('--crm-surface', next.surface_color);
        crmRoot.style.setProperty('--crm-text', next.text_color);
        crmRoot.style.setProperty('--crm-border', hexToRgba(next.text_color, 0.12));
        crmRoot.style.setProperty('--crm-muted', hexToRgba(next.text_color, 0.55));
        crmRoot.style.setProperty('--crm-radius', border + 'px');
        crmRoot.style.setProperty('--crm-offset-x', offsetX + 'px');
        crmRoot.style.setProperty('--crm-offset-y', offsetY + 'px');
        crmRoot.style.setProperty('--crm-panel-width', panelWidth + 'px');
        crmRoot.style.setProperty('--crm-launcher-size', launcher + 'px');
        crmRoot.style.setProperty('--crm-launcher-gap', '16px');
        crmRoot.style.setProperty('--crm-focus-ring', hexToRgba(next.accent_color, 0.15));

        const usesDefaultTheme =
            next.background_color === DEFAULT_CONFIG.background_color &&
            next.surface_color === DEFAULT_CONFIG.surface_color &&
            next.text_color === DEFAULT_CONFIG.text_color;
        crmRoot.dataset.themeDefaults = usesDefaultTheme ? 'true' : 'false';

        const title = next.title || DEFAULT_CONFIG.title;
        headTitle.textContent = title === DEFAULT_CONFIG.title ? t(title) : title;
        setAvatarContent(headAvatar, next.avatar_url, titleInitial(title), 'crm-ai-head-initial');
        headSub.textContent = (next.subtitle || DEFAULT_CONFIG.subtitle || 'Online') === DEFAULT_CONFIG.subtitle ? t(DEFAULT_CONFIG.subtitle) : (next.subtitle || DEFAULT_CONFIG.subtitle || 'Online');
        launcherLabel.textContent = (next.launcher_label || '') === DEFAULT_CONFIG.launcher_label ? t(DEFAULT_CONFIG.launcher_label) : (next.launcher_label || '');
        launcherLabel.classList.toggle('is-visible', Boolean(next.launcher_label));
        input.placeholder = (next.input_placeholder || DEFAULT_CONFIG.input_placeholder) === DEFAULT_CONFIG.input_placeholder ? t(DEFAULT_CONFIG.input_placeholder) : (next.input_placeholder || DEFAULT_CONFIG.input_placeholder);
        sendBtn.setAttribute('aria-label', next.send_button_label === DEFAULT_CONFIG.send_button_label ? t(DEFAULT_CONFIG.send_button_label) : next.send_button_label);
        config.suggested_prompts = parseSuggestedPrompts(next.suggested_prompts);

        iconChat.innerHTML = LAUNCHER_ICONS[next.launcher_icon] || LAUNCHER_ICONS.chat;

        if (isOpen && !hasUserMessages()) {
            renderSuggestedPrompts();
        }
    }

    function resolveApiBase(script) {
        return new URL('api/public/chat', script.src).toString().replace(/\/$/, '');
    }

    function parseBoolean(value) {
        if (value === undefined || value === null || value === '') return undefined;
        return value === true || value === 'true' || value === '1';
    }

    function mergeConfig(base, patch) {
        const merged = { ...base };
        Object.keys(patch || {}).forEach((key) => {
            if (patch[key] === undefined || patch[key] === null) {
                return;
            }

            if (key === 'suggested_prompts') {
                merged[key] = parseSuggestedPrompts(patch[key]);
                return;
            }

            if (key === 'initial_open') {
                merged[key] = parseBoolean(patch[key]) ?? false;
                return;
            }

            if (patch[key] === '') {
                return;
            }

            merged[key] = patch[key];
        });
        return merged;
    }

    function unlockNotificationSound() {
        if (!window.AudioContext && !window.webkitAudioContext) return;
        notificationAudioContext = new (window.AudioContext || window.webkitAudioContext)();
        notificationAudioContext.resume?.();
    }

    function showUnreadNotification() {
        launcherBadge.classList.add('is-visible');
        playNotificationSound();
    }

    function clearUnreadNotification() {
        launcherBadge.classList.remove('is-visible');
    }

    function playNotificationSound() {
        if (!notificationAudioContext || notificationAudioContext.state === 'suspended') return;
        const oscillator = notificationAudioContext.createOscillator();
        const gain = notificationAudioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(880, notificationAudioContext.currentTime);
        gain.gain.setValueAtTime(0.0001, notificationAudioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.07, notificationAudioContext.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, notificationAudioContext.currentTime + 0.18);
        oscillator.connect(gain).connect(notificationAudioContext.destination);
        oscillator.start();
        oscillator.stop(notificationAudioContext.currentTime + 0.2);
    }

    function setLoading(loading) {
        isLoading = loading;
        updateChatAvailability();
    }

    function chatBlockedByContact() {
        return (
            contact.classList.contains('is-visible') &&
            contactConfig.collect_on_start &&
            !contactConfig.has_contact
        );
    }

    function updateChatAvailability() {
        const blocked = chatBlockedByContact();
        const disabled = isLoading || isStarting || isChangingLanguage || blocked;
        languageSelect.disabled = isLoading || isStarting || isChangingLanguage;
        sendBtn.disabled = disabled;
        input.disabled = disabled;
        messages.querySelectorAll('[data-reply]').forEach((action) => {
            action.disabled = disabled || action.dataset.expired === 'true';
        });
        form.classList.toggle('is-blocked', blocked);
        panel.classList.toggle('crm-ai-panel--contact', contact.classList.contains('is-visible'));
    }

    function showContact(reason) {
        if (contactConfig.has_contact || !contactConfig.fields.length) return;

        contactConfig.reason = reason === 'start' ? 'start' : 'fallback';
        contactErrors = {};
        contact.classList.add('is-visible');
        renderContactForm(getContactFormValues());
        updateChatAvailability();

        const firstInput = contact.querySelector('input:not([disabled])');
        if (firstInput) {
            requestAnimationFrame(() => firstInput.focus());
        }
    }

    function hideContact() {
        contact.classList.remove('is-visible');
        contactConfig.reason = null;
        contactErrors = {};
        updateChatAvailability();
    }

    function completeContactSubmission() {
        contactConfig.has_contact = true;
        state.has_contact = true;
        sessionStorage.setItem(storageKey, JSON.stringify(state));
        updateChatAvailability();

        const card = contact.querySelector('.crm-ai-contact-card');
        if (card) {
            card.classList.add('is-success');
            card.innerHTML =
                '<div class="crm-ai-contact-success">' +
                '<span class="crm-ai-contact-success-icon" aria-hidden="true">' +
                '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>' +
                '</span>' +
                ("<p class=\"crm-ai-contact-success-title\">" + escapeHtml(t("Details saved")) + "</p>") +
                '<p class="crm-ai-contact-success-text">' + escapeHtml(t('Thanks — our team can follow up when needed.')) + '</p>' +
                '</div>';
        }

        window.setTimeout(() => {
            hideContact();
            requestAnimationFrame(() => input.focus());
        }, 1400);
    }

    function setContactSubmitting(submitting) {
        contact.classList.toggle('is-submitting', submitting);
        const submitBtn = contact.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = submitting;
        contact.querySelectorAll('input').forEach((field) => {
            field.disabled = submitting;
        });
        setLoading(submitting);
    }

    function getContactFormValues() {
        const values = {};
        contactConfig.fields.forEach((field) => {
            const key = field === 'name' ? 'visitor_name' : field === 'email' ? 'visitor_email' : 'visitor_phone';
            const input = contact.querySelector('[name="' + key + '"]');
            if (input && input.value) {
                values[field] = input.value;
            }
        });
        return values;
    }

    function shouldPromptContact(payload) {
        if (contactConfig.has_contact || !contactConfig.fields.length) return false;
        return Boolean(payload && (payload.fallback || payload.needs_contact));
    }

    function applyContactConfig(res) {
        contactConfig.fields = Array.isArray(res.contact_fields) ? res.contact_fields : ['name', 'email'];
        contactConfig.required = Array.isArray(res.contact_required) ? res.contact_required : ['email'];
        contactConfig.has_contact = Boolean(res.has_contact);
        contactConfig.collect_on_start = Boolean(res.collect_contact_on_start);
        contactConfig.countryCode = typeof res.country_code === 'string' ? res.country_code : null;

        if (res.has_contact) {
            state.has_contact = true;
            sessionStorage.setItem(storageKey, JSON.stringify(state));
            hideContact();
        }

        renderContactForm(res.contact || {});
        updateChatAvailability();
    }

    function renderContactForm(values) {
        if (contactConfig.has_contact) {
            contact.innerHTML = '';
            return;
        }

        const copy = Object.fromEntries(Object.entries(contactCopy(contactConfig.reason || 'fallback')).map(([key, value]) => [key, t(value)]));
        const fieldDefs = {
            name: {
                name: 'visitor_name',
                type: 'text',
                label: 'Name',
                placeholder: 'Jane Smith',
                autocomplete: 'name',
            },
            email: {
                name: 'visitor_email',
                type: 'email',
                label: 'Email',
                placeholder: 'you@company.com',
                autocomplete: 'email',
            },
            phone: {
                name: 'visitor_phone',
                type: 'tel',
                label: 'Phone',
                placeholder: '+1 555 0100',
                autocomplete: 'tel',
            },
        };

        const fields = contactConfig.fields
            .filter((field) => fieldDefs[field])
            .map((field) => {
                const def = fieldDefs[field];
                const isRequired = contactConfig.required.includes(field);
                const stored = values[field] || '';
                const error = contactErrors[def.name] || '';
                const invalid = error ? ' aria-invalid="true"' : '';
                const describedBy = error ? ' aria-describedby="crm-ai-error-' + def.name + '"' : '';

                const phoneControl = field === 'phone'
                    ? ("<div class=\"crm-ai-phone-control\"><select name=\"visitor_phone_country\" aria-label=\"" + escapeAttr(t("Phone country")) + "\">") + countryOptions(contactConfig.countryCode) + '</select>'
                    : '';
                const phoneControlEnd = field === 'phone' ? '</div>' : '';
                return (
                    '<label class="crm-ai-field">' +
                    '<span class="crm-ai-field-label">' +
                    escapeHtml(t(def.label)) +
                    (isRequired ? ' <span class="crm-ai-required">*</span>' : '') +
                    '</span>' +
                    phoneControl +
                    '<input name="' +
                    def.name +
                    '" dir="' + (def.type === 'text' ? widgetLocalization.direction() : 'ltr') + '" type="' +
                    def.type +
                    '" placeholder="' +
                    escapeAttr(def.placeholder) +
                    '" autocomplete="' +
                    def.autocomplete +
                    '"' +
                    (isRequired ? ' required' : '') +
                    (stored ? ' value="' + escapeAttr(stored) + '"' : '') +
                    invalid +
                    describedBy +
                    ' />' + phoneControlEnd +
                    (error
                        ? '<span id="crm-ai-error-' +
                          def.name +
                          '" class="crm-ai-field-error" role="alert">' +
                          escapeHtml(t(error)) +
                          '</span>'
                        : '') +
                    '</label>'
                );
            })
            .join('');

        const formError = contactErrors._form
            ? '<p class="crm-ai-contact-form-error" role="alert">' + escapeHtml(t(contactErrors._form)) + '</p>'
            : '';
        const canSkip = contactConfig.required.length === 0;
        const skipBtn = canSkip
            ? ("<button type=\"button\" class=\"crm-ai-contact-skip\" data-contact-skip>" + escapeHtml(t("Not now")) + "</button>")
            : '';

        contact.innerHTML =
            '<div class="crm-ai-contact-card">' +
            ("<button type=\"button\" class=\"crm-ai-contact-back\" data-contact-back aria-label=\"" + escapeAttr(t("Back to chat")) + "\">" + escapeHtml(t("Back to chat")) + "</button>") +
            '<div class="crm-ai-contact-header">' +
            '<span class="crm-ai-contact-icon" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>' +
            '</span>' +
            '<div class="crm-ai-contact-headings">' +
            '<p class="crm-ai-contact-title">' +
            escapeHtml(copy.title) +
            '</p>' +
            '<p class="crm-ai-contact-hint">' +
            escapeHtml(copy.hint) +
            '</p>' +
            '</div>' +
            '</div>' +
            '<div class="crm-ai-contact-fields">' +
            fields +
            '</div>' +
            formError +
            '<div class="crm-ai-contact-actions">' +
            '<button type="submit">' +
            escapeHtml(copy.submit) +
            '</button>' +
            skipBtn +
            '</div>' +
            '<p class="crm-ai-contact-privacy">' +
            escapeHtml(copy.privacy) +
            '</p>' +
            '</div>';
    }

    function escapeAttr(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;');
    }

    function startPayload() {
        const utm = parseUtmParams();
        let timezone = null;
        try {
            timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        } catch {
            timezone = null;
        }

        return {
            locale: widgetLocalization.locale(),
            visitor_id: state.visitor_id,
            source_url: location.href,
            referrer_url: document.referrer || null,
            timezone,
            utm_source: utm.source,
            utm_medium: utm.medium,
            utm_campaign: utm.campaign,
        };
    }

    function countryOptions(defaultCountry) {
        const countries = [
            ['US', '+1', 'United States'], ['CA', '+1', 'Canada'], ['GB', '+44', 'United Kingdom'],
            ['TR', '+90', 'Türkiye'], ['DE', '+49', 'Germany'], ['FR', '+33', 'France'],
            ['AE', '+971', 'United Arab Emirates'], ['SA', '+966', 'Saudi Arabia'], ['IN', '+91', 'India'],
        ];
        return countries.map(([code, dial, name]) => '<option value="' + code + '" data-dial="' + dial + '"' + (code === defaultCountry ? ' selected' : '') + '>' + escapeHtml(name + ' (' + dial + ')') + '</option>').join('');
    }

    function pageContext() {
        return {
            url: location.href,
            title: document.title || null,
        };
    }

    function parseUtmParams() {
        try {
            const params = new URL(location.href).searchParams;
            return {
                source: params.get('utm_source'),
                medium: params.get('utm_medium'),
                campaign: params.get('utm_campaign'),
            };
        } catch {
            return { source: null, medium: null, campaign: null };
        }
    }

    function hasUserMessages() {
        return messages.querySelector('.crm-ai-user') !== null;
    }

    function hideSuggestedPrompts() {
        messages.querySelectorAll('.crm-ai-prompts').forEach((element) => element.remove());
    }

    function renderSuggestedPrompts() {
        hideSuggestedPrompts();

        if (hasUserMessages()) {
            return;
        }

        const prompts = resolvedSuggestedPrompts(config.suggested_prompts);

        if (!prompts.length) {
            return;
        }

        const container = document.createElement('div');
        container.className = 'crm-ai-prompts';

        prompts.forEach((text) => {
            const promptButton = document.createElement('button');
            promptButton.type = 'button';
            promptButton.className = 'crm-ai-prompt';
            promptButton.textContent = DEFAULT_SUGGESTED_PROMPTS.includes(text) ? t(text) : text;
            promptButton.addEventListener('click', () => handlePromptClick(promptButton.textContent));
            container.appendChild(promptButton);
        });

        messages.appendChild(container);
        scrollToBottom();
    }

    async function handlePromptClick(text) {
        if (isLoading || isStarting || isChangingLanguage || chatBlockedByContact()) {
            return;
        }

        input.value = text;
        form.requestSubmit();
    }

    function handleReplyActionClick(event) {
        const action = event.target.closest('[data-reply]');
        if (!action || !messages.contains(action) || action.disabled || action.dataset.expired === 'true') return;
        try {
            const reply = decodeURIComponent(action.dataset.reply);
            if (reply.trim() && reply.length <= 500) handlePromptClick(reply);
        } catch {
            return;
        }
    }

    function isNearBottom() {
        return messages.scrollHeight - messages.scrollTop - messages.clientHeight < 48;
    }

    function updateNewMessagesButton() {
        followingLatestMessages = isNearBottom();
        if (followingLatestMessages) hasUnreadMessages = false;
        newMessagesButton.classList.toggle('is-visible', hasUnreadMessages);
    }

    function scrollToBottom(force = false, markUnread = true) {
        if (!force && !followingLatestMessages) {
            if (markUnread) hasUnreadMessages = true;
            newMessagesButton.classList.toggle('is-visible', hasUnreadMessages);
            return;
        }
        followingLatestMessages = true;
        hasUnreadMessages = false;
        messages.scrollTop = messages.scrollHeight;
        newMessagesButton.classList.remove('is-visible');
    }

    function add(role, text, options = {}) {
        const wrap = document.createElement('div');
        wrap.className = 'crm-ai-msg crm-ai-' + role;

        if (role === 'assistant') {
            const avatar = document.createElement('div');
            avatar.className = 'crm-ai-avatar';
            avatar.setAttribute('aria-hidden', 'true');
            setAvatarContent(avatar, config.avatar_url, titleInitial(config.title));
            wrap.appendChild(avatar);
        }

        const bubble = document.createElement('div');
        bubble.className = 'crm-ai-bubble';

        if (options.loading) {
            bubble.innerHTML = ("<span class=\"crm-ai-typing\" aria-label=\"" + escapeAttr(t("Assistant is typing")) + "\"><span></span><span></span><span></span></span>");
            bubble.dataset.loading = 'true';
        } else {
            setBubbleContent(bubble, text, role);
        }

        const messageContent = document.createElement('div');
        messageContent.className = 'crm-ai-message-content';
        messageContent.appendChild(bubble);
        wrap.appendChild(messageContent);
        if (role === 'assistant' && options.messageId) {
            attachFeedback(wrap, options.messageId);
        }
        messages.appendChild(wrap);
        messageResizeObserver?.observe(wrap);
        scrollToBottom();

        return wrap;
    }

    async function submitFeedback(messageId, vote) {
        if (!vote || !state.conversation_id) return;
        try {
            await post('/feedback', { conversation_id: state.conversation_id, chat_message_id: messageId, vote });
        } catch {
            return;
        }
    }

    function attachFeedback(node, messageId) {
        if (node.querySelector('.crm-ai-feedback')) return;
        const feedback = document.createElement('div');
        feedback.className = 'crm-ai-feedback';
        feedback.innerHTML = ("<span class=\"crm-ai-feedback-label\" data-i18n=\"Was this helpful?\">" + escapeHtml(t("Was this helpful?")) + "</span><button type=\"button\" aria-label=\"" + escapeAttr(t("Helpful")) + "\" aria-pressed=\"false\" data-i18n-aria-label=\"Helpful\" data-feedback=\"up\">\ud83d\udc4d</button><button type=\"button\" aria-label=\"" + escapeAttr(t("Not helpful")) + "\" aria-pressed=\"false\" data-i18n-aria-label=\"Not helpful\" data-feedback=\"down\">\ud83d\udc4e</button>");
        feedback.addEventListener('click', (event) => {
            const button = event.target.closest('[data-feedback]');
            if (!button) return;

            feedback.querySelectorAll('[data-feedback]').forEach((item) => {
                const selected = item === button;
                item.classList.toggle('is-selected', selected);
                item.setAttribute('aria-pressed', String(selected));
            });
            feedback.classList.add('is-submitted');
            submitFeedback(messageId, button.dataset.feedback);
        });
        (node.querySelector('.crm-ai-message-content') || node).appendChild(feedback);
    }

    function renderCatalogs(node, catalogs) {
        if (!Array.isArray(catalogs) || !catalogs.length) return;
        const content = node.querySelector('.crm-ai-message-content');
        if (!content) return;
        content.querySelector('.crm-ai-catalogs')?.remove();
        const container = document.createElement('div');
        container.className = 'crm-ai-catalogs';
        container.innerHTML = catalogMarkup(catalogs, { view: t('View item') }, getBubble(node)?.textContent || '');
        content.appendChild(container);
        scrollToBottom();
    }

    function getBubble(node) {
        return node.querySelector('.crm-ai-bubble');
    }

    function clearLoading(node) {
        const bubble = getBubble(node);
        if (!bubble || bubble.dataset.loading !== 'true') return;
        delete bubble.dataset.loading;
        delete bubble.dataset.rawText;
        bubble.textContent = '';
        bubble.classList.remove('crm-ai-formatted');
        bubble.removeAttribute('dir');
    }

    function messageRole(node) {
        const wrap = node.classList && node.classList.contains('crm-ai-msg') ? node : node.closest('.crm-ai-msg');
        if (!wrap) return 'assistant';
        return wrap.classList.contains('crm-ai-user') ? 'user' : 'assistant';
    }

    function setBubbleContent(bubble, text, role) {
        const raw = String(text || '');
        bubble.dir = messageDirection(raw);
        if (role === 'user') {
            delete bubble.dataset.rawText;
            bubble.classList.remove('crm-ai-formatted');
            bubble.textContent = raw;
            return;
        }

        bubble.dataset.rawText = raw;
        bubble.classList.add('crm-ai-formatted');
        bubble.innerHTML = formatMarkdown(raw);
        bubble.querySelectorAll('[data-reply]').forEach((action) => {
            action.disabled = isLoading || isStarting || isChangingLanguage || chatBlockedByContact();
        });
    }

    function setBubbleText(node, text) {
        const bubble = getBubble(node);
        if (!bubble) return;
        delete bubble.dataset.loading;
        setBubbleContent(bubble, text, messageRole(node));
        scrollToBottom();
    }

    function appendStreamingBubbleText(node, delta) {
        const bubble = getBubble(node);
        if (!bubble) return;
        const raw = (bubble.dataset.rawText || bubble.textContent || '') + delta;
        bubble.dataset.rawText = raw;
        bubble.dir = messageDirection(raw);
        bubble.classList.remove('crm-ai-formatted');
        bubble.textContent = raw;
    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
    }

    function hexToRgba(hex, alpha) {
        const normalized = String(hex || '#111827').replace('#', '');
        if (normalized.length !== 6) return 'rgba(17, 24, 39, ' + alpha + ')';
        const r = parseInt(normalized.slice(0, 2), 16);
        const g = parseInt(normalized.slice(2, 4), 16);
        const b = parseInt(normalized.slice(4, 6), 16);
        return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
    }

    function buildMarkup() {
        return `
        <style>
            .crm-ai-root *, .crm-ai-root *::before, .crm-ai-root *::after { box-sizing: border-box; }
            .crm-ai-root {
                --crm-primary: #111827;
                --crm-primary-hover: color-mix(in srgb, var(--crm-primary) 88%, #000);
                --crm-accent: #2563eb;
                --crm-accent-hover: color-mix(in srgb, var(--crm-accent) 88%, #000);
                --crm-bg: #f3f4f6;
                --crm-surface: #ffffff;
                --crm-border: #e5e7eb;
                --crm-muted: #6b7280;
                --crm-text: #111827;
                --crm-radius: 16px;
                --crm-shadow: 0 24px 64px rgba(15, 23, 42, 0.16), 0 8px 20px rgba(15, 23, 42, 0.08);
                --crm-offset-x: 16px;
                --crm-offset-y: 16px;
                --crm-panel-width: 400px;
                --crm-launcher-size: 56px;
                --crm-launcher-gap: 16px;
                --crm-focus-ring: rgba(37, 99, 235, 0.15);
                --crm-online: #22c55e;
                font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
                -webkit-font-smoothing: antialiased;
            }
            @media (prefers-color-scheme: dark) {
                .crm-ai-root[data-theme-defaults="true"] {
                    --crm-bg: #0f172a;
                    --crm-surface: #1e293b;
                    --crm-border: rgba(148, 163, 184, 0.18);
                    --crm-text: #f1f5f9;
                    --crm-muted: #94a3b8;
                    --crm-shadow: 0 24px 64px rgba(0, 0, 0, 0.45), 0 8px 20px rgba(0, 0, 0, 0.25);
                }
            }
            .crm-ai-btn {
                position: fixed;
                z-index: 2147483647;
                border: 0;
                border-radius: 999px;
                background: linear-gradient(145deg, rgba(255, 255, 255, 0.14), transparent 65%), var(--crm-primary);
                color: #fff;
                width: var(--crm-launcher-size);
                height: var(--crm-launcher-size);
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.22), 0 6px 14px rgba(15, 23, 42, 0.2), 0 14px 32px color-mix(in srgb, var(--crm-primary) 30%, transparent);
                cursor: pointer;
                transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
            }
            .crm-ai-root[data-config-ready="false"] { visibility: hidden; }
            .crm-ai-root[data-config-ready="true"] .crm-ai-btn {
                animation: crm-ai-launcher-in 0.45s ease backwards;
            }
            .crm-ai-btn::before {
                content: '';
                position: absolute;
                inset: -6px;
                border: 1px solid color-mix(in srgb, var(--crm-accent) 24%, transparent);
                border-radius: inherit;
                box-shadow: 0 0 22px color-mix(in srgb, var(--crm-accent) 20%, transparent);
                pointer-events: none;
                opacity: 0.65;
                animation: crm-ai-launcher-glow 3.6s ease-in-out 1s 3;
                transition: opacity 0.2s ease;
            }
            .crm-ai-btn:is(:hover, :focus-visible)::before { animation: none; opacity: 1; }
            .crm-ai-btn.is-open::before { animation: none; opacity: 0; }
            @keyframes crm-ai-launcher-glow {
                0%, 100% { transform: scale(1); opacity: 0.65; }
                50% { transform: scale(1.12); opacity: 0.15; }
            }
            .crm-ai-root[data-position="bottom-right"] .crm-ai-btn {
                right: max(var(--crm-offset-x), env(safe-area-inset-right));
                bottom: max(var(--crm-offset-y), env(safe-area-inset-bottom));
            }
            .crm-ai-root[data-position="bottom-left"] .crm-ai-btn {
                left: max(var(--crm-offset-x), env(safe-area-inset-left));
                bottom: max(var(--crm-offset-y), env(safe-area-inset-bottom));
            }
            .crm-ai-root[data-position="top-right"] .crm-ai-btn {
                right: max(var(--crm-offset-x), env(safe-area-inset-right));
                top: max(var(--crm-offset-y), env(safe-area-inset-top));
            }
            .crm-ai-root[data-position="top-left"] .crm-ai-btn {
                left: max(var(--crm-offset-x), env(safe-area-inset-left));
                top: max(var(--crm-offset-y), env(safe-area-inset-top));
            }
            .crm-ai-btn:hover { background: var(--crm-primary-hover); transform: scale(1.05); box-shadow: 0 14px 36px rgba(15, 23, 42, 0.32); }
            .crm-ai-btn:active { transform: scale(0.97); }
            .crm-ai-btn:focus-visible { outline: 3px solid var(--crm-accent); outline-offset: 4px; }
            .crm-ai-btn svg {
                position: absolute;
                width: calc(var(--crm-launcher-size) * 0.46);
                height: calc(var(--crm-launcher-size) * 0.46);
                fill: none;
                stroke: currentColor;
                stroke-width: 2;
                stroke-linecap: round;
                stroke-linejoin: round;
                transition: opacity 0.22s ease, transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
            }
            .crm-ai-icon-chat { opacity: 1; transform: scale(1) rotate(0deg); }
            .crm-ai-icon-close { opacity: 0; transform: scale(0.55) rotate(-90deg); }
            .crm-ai-btn.is-open .crm-ai-icon-chat { opacity: 0; transform: scale(0.55) rotate(90deg); }
            .crm-ai-btn.is-open .crm-ai-icon-close { opacity: 1; transform: scale(1) rotate(0deg); }
            .crm-ai-btn.is-open { background: var(--crm-muted); }
            .crm-ai-launcher-label {
                position: fixed;
                z-index: 2147483646;
                display: none;
                max-width: min(220px, calc(100vw - var(--crm-offset-x) - var(--crm-launcher-size) - 28px));
                padding: 10px 14px;
                border: 1px solid var(--crm-border);
                border-radius: 999px;
                background: var(--crm-surface);
                box-shadow: 0 4px 8px rgba(15, 23, 42, 0.04), 0 10px 28px rgba(15, 23, 42, 0.12);
                color: var(--crm-text);
                font-size: 13px;
                font-weight: 600;
                line-height: 1.5;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .crm-ai-launcher-label.is-visible { display: block; }
            .crm-ai-root[data-config-ready="true"] .crm-ai-launcher-label.is-visible {
                animation: crm-ai-launcher-in 0.45s ease 0.15s backwards;
            }
            .crm-ai-launcher-label.is-hidden { display: none; }
            .crm-ai-root[data-position="bottom-right"] .crm-ai-launcher-label { right: calc(var(--crm-offset-x) + var(--crm-launcher-size) + 12px); bottom: calc(var(--crm-offset-y) + 8px); }
            .crm-ai-root[data-position="bottom-left"] .crm-ai-launcher-label { left: calc(var(--crm-offset-x) + var(--crm-launcher-size) + 12px); bottom: calc(var(--crm-offset-y) + 8px); }
            .crm-ai-root[data-position="top-right"] .crm-ai-launcher-label { right: calc(var(--crm-offset-x) + var(--crm-launcher-size) + 12px); top: calc(var(--crm-offset-y) + 8px); }
            .crm-ai-root[data-position="top-left"] .crm-ai-launcher-label { left: calc(var(--crm-offset-x) + var(--crm-launcher-size) + 12px); top: calc(var(--crm-offset-y) + 8px); }
            .crm-ai-launcher-badge { position: absolute; top: -3px; right: -3px; display: none; width: 14px; height: 14px; border: 2px solid var(--crm-surface); border-radius: 999px; background: #ef4444; box-shadow: 0 0 0 2px var(--crm-primary); }
            .crm-ai-launcher-badge.is-visible { display: block; animation: crm-ai-badge-pulse 1.4s ease-in-out infinite; }
            @keyframes crm-ai-badge-pulse { 50% { transform: scale(1.18); } }
            @keyframes crm-ai-launcher-in {
                from { opacity: 0; transform: scale(0.82) translateY(8px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
            }
            .crm-ai-panel {
                position: fixed;
                z-index: 2147483647;
                width: min(var(--crm-panel-width), calc(100vw - 32px));
                height: min(580px, calc(100dvh - 120px));
                display: none;
                flex-direction: column;
                background: var(--crm-surface);
                border: 1px solid var(--crm-border);
                border-radius: var(--crm-radius);
                box-shadow: var(--crm-shadow);
                color: var(--crm-text);
                overflow: hidden;
                opacity: 0;
                transform: translateY(12px) scale(0.98);
                transition: opacity 0.22s ease, transform 0.22s ease;
            }
            .crm-ai-root[data-position="bottom-right"] .crm-ai-panel {
                right: max(var(--crm-offset-x), env(safe-area-inset-right));
                bottom: calc(max(var(--crm-offset-y), env(safe-area-inset-bottom)) + var(--crm-launcher-size) + var(--crm-launcher-gap));
            }
            .crm-ai-root[data-position="bottom-left"] .crm-ai-panel {
                left: max(var(--crm-offset-x), env(safe-area-inset-left));
                bottom: calc(max(var(--crm-offset-y), env(safe-area-inset-bottom)) + var(--crm-launcher-size) + var(--crm-launcher-gap));
            }
            .crm-ai-root[data-position="top-right"] .crm-ai-panel {
                right: max(var(--crm-offset-x), env(safe-area-inset-right));
                top: calc(max(var(--crm-offset-y), env(safe-area-inset-top)) + var(--crm-launcher-size) + var(--crm-launcher-gap));
            }
            .crm-ai-root[data-position="top-left"] .crm-ai-panel {
                left: max(var(--crm-offset-x), env(safe-area-inset-left));
                top: calc(max(var(--crm-offset-y), env(safe-area-inset-top)) + var(--crm-launcher-size) + var(--crm-launcher-gap));
            }
            .crm-ai-panel.is-open {
                display: flex;
                opacity: 1;
                transform: translateY(0) scale(1);
            }
            .crm-ai-sheet-handle {
                display: none;
                flex-shrink: 0;
                padding: 10px 0 2px;
                background: var(--crm-surface);
            }
            .crm-ai-sheet-handle::before {
                content: "";
                display: block;
                width: 36px;
                height: 4px;
                margin: 0 auto;
                border-radius: 999px;
                background: var(--crm-border);
            }
            .crm-ai-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 14px 16px;
                background: var(--crm-surface);
                border-bottom: 1px solid var(--crm-border);
                color: var(--crm-text);
                flex-shrink: 0;
            }
            .crm-ai-head-brand {
                display: flex;
                align-items: center;
                gap: 12px;
                min-width: 0;
            }
            .crm-ai-head-avatar {
                flex-shrink: 0;
                width: 40px;
                height: 40px;
                border-radius: 999px;
                display: flex;
                align-items: center;
                justify-content: center;
                background: color-mix(in srgb, var(--crm-accent) 14%, var(--crm-surface));
                border: 2px solid color-mix(in srgb, var(--crm-primary) 18%, transparent);
                color: var(--crm-primary);
                font-size: 15px;
                font-weight: 700;
            }
            .crm-ai-avatar-image {
                width: 100%;
                height: 100%;
                border-radius: inherit;
                object-fit: cover;
            }
            .crm-ai-head-info { min-width: 0; }
            .crm-ai-head-title { font-size: 15px; font-weight: 600; line-height: 1.3; color: var(--crm-text); }
            .crm-ai-head-status {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-top: 2px;
            }
            .crm-ai-online-dot {
                width: 8px;
                height: 8px;
                border-radius: 999px;
                background: var(--crm-online);
                box-shadow: 0 0 0 2px color-mix(in srgb, var(--crm-online) 25%, transparent);
                flex-shrink: 0;
            }
            .crm-ai-head-sub { font-size: 12px; color: var(--crm-muted); line-height: 1.3; }
            .crm-ai-language-control {
                position: relative;
                flex-shrink: 0;
                width: 36px;
                height: 36px;
                margin-inline-start: auto;
                border-radius: 10px;
            }
            .crm-ai-language-control[hidden] { display: none; }
            .crm-ai-language-control::before {
                content: attr(data-flag);
                display: grid;
                place-items: center;
                height: 100%;
                font-size: 22px;
                line-height: 1;
                pointer-events: none;
            }
            .crm-ai-language-control:hover { background: color-mix(in srgb, var(--crm-text) 6%, transparent); }
            .crm-ai-language-control:focus-within { outline: 2px solid var(--crm-accent); outline-offset: 2px; }
            .crm-ai-language {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                opacity: 0;
                cursor: pointer;
                font: inherit;
                font-size: 14px;
            }
            .crm-ai-language-control:has(select:disabled) { opacity: 0.6; }
            .crm-ai-language:disabled { cursor: wait; }
            .crm-ai-root[dir="rtl"] .crm-ai-send svg { transform: scaleX(-1); }
            .crm-ai-close {
                flex-shrink: 0;
                border: 0;
                background: color-mix(in srgb, var(--crm-text) 6%, transparent);
                color: var(--crm-muted);
                width: 32px;
                height: 32px;
                border-radius: 8px;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: background 0.15s ease, color 0.15s ease;
            }
            .crm-ai-close:hover { background: color-mix(in srgb, var(--crm-text) 10%, transparent); color: var(--crm-text); }
            .crm-ai-close:focus-visible { outline: 3px solid var(--crm-focus-ring); outline-offset: 2px; }
            .crm-ai-close svg { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 2; }
            .crm-ai-msgs {
                flex: 1;
                min-height: 0;
                padding: 16px;
                overflow-y: auto;
                overflow-x: hidden;
                background: var(--crm-bg);
                scroll-behavior: auto;
                -webkit-overflow-scrolling: touch;
                position: relative;
            }
            .crm-ai-new-messages { position: absolute; z-index: 2; right: 16px; bottom: 76px; display: none; border: 0; border-radius: 999px; padding: 8px 12px; background: var(--crm-primary); color: #fff; font: inherit; font-size: 12px; box-shadow: 0 4px 14px rgba(15,23,42,.25); cursor: pointer; }
            .crm-ai-new-messages.is-visible { display: block; }
            .crm-ai-msg {
                margin: 0 0 14px;
                display: flex;
                max-width: 92%;
                animation: crm-ai-msg-in 0.22s ease both;
            }
            .crm-ai-msg:last-child { margin-bottom: 0; }
            .crm-ai-user {
                margin-inline-start: auto;
                flex-direction: column;
                align-items: flex-end;
            }
            .crm-ai-assistant {
                flex-direction: row;
                align-items: flex-end;
                gap: 8px;
            }
            .crm-ai-message-content { display: flex; min-width: 0; flex-direction: column; }
            .crm-ai-assistant .crm-ai-message-content { max-width: calc(100% - 36px); }
            @keyframes crm-ai-msg-in {
                from { opacity: 0; transform: translateY(6px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .crm-ai-avatar {
                flex-shrink: 0;
                width: 28px;
                height: 28px;
                border-radius: 999px;
                display: flex;
                align-items: center;
                justify-content: center;
                background: color-mix(in srgb, var(--crm-accent) 14%, var(--crm-surface));
                border: 1px solid var(--crm-border);
                color: var(--crm-primary);
                font-size: 11px;
                font-weight: 700;
            }
            .crm-ai-bubble {
                padding: 10px 14px;
                border-radius: 18px;
                line-height: 1.5;
                font-size: 14px;
                word-wrap: break-word;
                overflow-wrap: anywhere;
                text-align: start;
            }
            .crm-ai-bubble[dir="rtl"] { text-align: right; }
            .crm-ai-user .crm-ai-bubble {
                background: var(--crm-accent);
                color: #fff;
                border-bottom-right-radius: 6px;
                box-shadow: 0 4px 14px color-mix(in srgb, var(--crm-accent) 28%, transparent);
            }
            .crm-ai-assistant .crm-ai-bubble {
                background: var(--crm-surface);
                border: 1px solid var(--crm-border);
                color: var(--crm-text);
                border-bottom-left-radius: 6px;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
            }
            .crm-ai-prompts {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin: 4px 0 0 36px;
                max-width: calc(100% - 36px);
            }
            .crm-ai-prompt {
                font: inherit;
                font-size: 13px;
                line-height: 1.35;
                text-align: start;
                color: var(--crm-text);
                background: var(--crm-surface);
                border: 1px solid var(--crm-border);
                border-radius: 999px;
                padding: 8px 14px;
                cursor: pointer;
                transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
            }
            .crm-ai-prompt:hover:not(:disabled) {
                border-color: color-mix(in srgb, var(--crm-accent) 45%, var(--crm-border));
                background: color-mix(in srgb, var(--crm-accent) 8%, var(--crm-surface));
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
            }
            .crm-ai-prompt:focus-visible {
                outline: 3px solid var(--crm-focus-ring);
                outline-offset: 2px;
            }
            .crm-ai-prompt:disabled { opacity: 0.45; cursor: not-allowed; }
            .crm-ai-bubble.crm-ai-formatted > :first-child { margin-top: 0; }
            .crm-ai-bubble.crm-ai-formatted > :last-child { margin-bottom: 0; }
            .crm-ai-bubble.crm-ai-formatted p,
            .crm-ai-bubble.crm-ai-formatted ul,
            .crm-ai-bubble.crm-ai-formatted ol,
            .crm-ai-bubble.crm-ai-formatted pre,
            .crm-ai-bubble.crm-ai-formatted blockquote,
            .crm-ai-bubble.crm-ai-formatted h3,
            .crm-ai-bubble.crm-ai-formatted h4,
            .crm-ai-bubble.crm-ai-formatted h5 {
                margin: 0 0 0.55em;
            }
            .crm-ai-bubble.crm-ai-formatted h3,
            .crm-ai-bubble.crm-ai-formatted h4,
            .crm-ai-bubble.crm-ai-formatted h5 {
                font-size: inherit;
                font-weight: 600;
                line-height: 1.35;
            }
            .crm-ai-bubble.crm-ai-formatted ul,
            .crm-ai-bubble.crm-ai-formatted ol {
                padding-inline-start: 1.25em;
            }
            .crm-ai-bubble.crm-ai-formatted li + li { margin-top: 0.2em; }
            .crm-ai-bubble.crm-ai-formatted code {
                font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
                font-size: 0.92em;
                background: color-mix(in srgb, var(--crm-text) 8%, transparent);
                padding: 0.1em 0.35em;
                border-radius: 4px;
            }
            .crm-ai-bubble.crm-ai-formatted pre {
                margin: 0 0 0.55em;
                padding: 10px 12px;
                border-radius: 8px;
                background: color-mix(in srgb, var(--crm-text) 8%, transparent);
                overflow-x: auto;
            }
            .crm-ai-bubble.crm-ai-formatted pre code {
                display: block;
                padding: 0;
                background: transparent;
                white-space: pre-wrap;
                word-break: break-word;
            }
            .crm-ai-bubble.crm-ai-formatted blockquote {
                margin: 0 0 0.55em;
                padding-inline-start: 10px;
                border-inline-start: 3px solid var(--crm-border);
                color: var(--crm-muted);
            }
            .crm-ai-assistant .crm-ai-bubble.crm-ai-formatted a {
                color: var(--crm-accent);
                text-decoration: underline;
                text-underline-offset: 2px;
            }
            .crm-ai-user .crm-ai-bubble.crm-ai-formatted a {
                color: #fff;
            }
            .crm-ai-reply-action,
            .crm-ai-assistant .crm-ai-bubble.crm-ai-formatted a.crm-ai-contact-action {
                display: inline-flex;
                align-items: center;
                min-height: 36px;
                margin: 4px 2px;
                padding: 6px 12px;
                border: 1px solid var(--crm-accent);
                border-radius: 999px;
                background: var(--crm-surface);
                color: var(--crm-accent);
                font: inherit;
                font-size: 13px;
                text-decoration: none;
                overflow-wrap: anywhere;
                cursor: pointer;
            }
            .crm-ai-reply-action:hover:not(:disabled),
            .crm-ai-contact-action:hover { filter: brightness(.9); }
            .crm-ai-reply-action:focus-visible,
            .crm-ai-contact-action:focus-visible { outline: 3px solid var(--crm-focus-ring); outline-offset: 2px; }
            .crm-ai-reply-action:disabled { opacity: .45; cursor: not-allowed; }
            .crm-ai-typing {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 12px 14px;
                min-height: 40px;
            }
            .crm-ai-typing span {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: var(--crm-muted);
                animation: crm-ai-bounce 1.2s infinite ease-in-out;
            }
            .crm-ai-typing span:nth-child(2) { animation-delay: 0.15s; }
            .crm-ai-typing span:nth-child(3) { animation-delay: 0.3s; }
            @keyframes crm-ai-bounce {
                0%, 60%, 100% { transform: translateY(0); opacity: 0.45; }
                30% { transform: translateY(-5px); opacity: 1; }
            }
            .crm-ai-form, .crm-ai-contact {
                display: flex;
                flex-direction: column;
                gap: 8px;
                padding: 12px 14px;
                border-top: 1px solid var(--crm-border);
                background: var(--crm-surface);
                flex-shrink: 0;
            }
            .crm-ai-form-row {
                display: flex;
                gap: 8px;
                align-items: center;
                padding: 4px;
                border: 1px solid var(--crm-border);
                border-radius: 999px;
                background: var(--crm-bg);
            }
            .crm-ai-form input, .crm-ai-contact input {
                width: 100%;
                border: 0;
                border-radius: 999px;
                padding: 10px 14px;
                font: inherit;
                font-size: 16px;
                color: var(--crm-text);
                background: transparent;
                outline: none;
            }
            .crm-ai-form input:focus, .crm-ai-contact input:focus {
                outline: none;
            }
            .crm-ai-form-row:focus-within {
                border-color: color-mix(in srgb, var(--crm-accent) 55%, var(--crm-border));
                box-shadow: 0 0 0 3px var(--crm-focus-ring);
            }
            .crm-ai-form input { flex: 1; min-width: 0; }
            .crm-ai-send {
                flex-shrink: 0;
                border: 0;
                border-radius: 999px;
                background: var(--crm-accent);
                color: #fff;
                width: 40px;
                height: 40px;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                transition: background 0.15s ease, opacity 0.15s ease, transform 0.15s ease;
            }
            .crm-ai-send svg { width: 18px; height: 18px; fill: currentColor; }
            .crm-ai-send:hover:not(:disabled) { background: var(--crm-accent-hover); transform: scale(1.04); }
            .crm-ai-send:disabled { opacity: 0.55; cursor: not-allowed; }
            .crm-ai-send:focus-visible { outline: 3px solid var(--crm-focus-ring); outline-offset: 2px; }
            .crm-ai-contact button[type="submit"] {
                border: 0;
                border-radius: 10px;
                background: var(--crm-primary);
                color: #fff;
                padding: 11px 16px;
                font: inherit;
                font-size: 14px;
                font-weight: 600;
                cursor: pointer;
                transition: background 0.15s ease, opacity 0.15s ease;
            }
            .crm-ai-contact button[type="submit"]:hover:not(:disabled) { background: var(--crm-primary-hover); }
            .crm-ai-contact button[type="submit"]:disabled { opacity: 0.55; cursor: not-allowed; }
            .crm-ai-contact {
                display: none;
                position: absolute;
                z-index: 4;
                inset: 0;
                overflow-y: auto;
                padding: 16px;
                background: var(--crm-bg);
            }
            .crm-ai-contact.is-visible { display: block; }
            .crm-ai-catalogs { display: grid; gap: 10px; margin-top: 10px; min-width: 0; }
            .crm-ai-catalog { display: grid; gap: 8px; }
            .crm-ai-catalog-title, .crm-ai-catalog-item-title, .crm-ai-catalog-price { font-weight: 600; margin: 0; }
            .crm-ai-catalog-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 8px; align-items: start; }
            .crm-ai-catalog-card { display: grid; gap: 12px; padding: 14px; background: var(--crm-surface); border: 1px solid var(--crm-border); border-radius: 10px; min-width: 0; overflow-wrap: anywhere; font-size: 13px; line-height: 1.45; }
            .crm-ai-catalog-overview { display: flex; align-items: start; gap: 12px; }
            .crm-ai-catalog-image { width: 56px; height: 80px; object-fit: contain; border-radius: 3px; flex-shrink: 0; }
            .crm-ai-catalog-details { display: grid; gap: 3px; min-width: 0; }
            .crm-ai-catalog-item-title { font-size: 14px; line-height: 1.35; color: var(--crm-text); }
            .crm-ai-catalog-subtitle, .crm-ai-catalog-description { margin: 0; color: var(--crm-muted); }
            .crm-ai-catalog-subtitle { font-size: 12px; }
            .crm-ai-catalog-notice { margin: 0; font-size: 11px; line-height: 1.5; color: var(--crm-muted); }
            .crm-ai-catalog-expanded { display: grid; gap: 10px; font-size: 12px; }
            .crm-ai-catalog-attributes { display: grid; gap: 4px; margin: 0; }
            .crm-ai-catalog-attributes > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 4px 12px; }
            .crm-ai-catalog-attributes dt { color: var(--crm-muted); }
            .crm-ai-catalog-attributes dd { margin: 0; color: var(--crm-text); }
            .crm-ai-catalog-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
            .crm-ai-catalog-actions .crm-ai-reply-action, .crm-ai-catalog-link { min-height: 36px; padding: 6px 0; box-sizing: border-box; font-size: 12px; }
            .crm-ai-catalog-actions .crm-ai-reply-action { padding-inline: 10px; }
            .crm-ai-catalog-link { display: inline-flex; align-items: center; color: var(--crm-accent); font-weight: 600; }
            .crm-ai-catalog-link:focus-visible { outline: 2px solid var(--crm-accent); outline-offset: 2px; border-radius: 3px; }
            .crm-ai-panel--contact .crm-ai-msgs {
                padding-bottom: 8px;
            }
            .crm-ai-form.is-blocked {
                opacity: 0.55;
                pointer-events: none;
            }
            .crm-ai-contact-card {
                display: flex;
                flex-direction: column;
                gap: 12px;
                padding: 14px;
                border: 1px solid color-mix(in srgb, var(--crm-accent) 28%, var(--crm-border));
                border-radius: 12px;
                background: var(--crm-surface);
                box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
            }
            .crm-ai-contact-back { align-self: flex-start; border: 0; background: transparent; color: var(--crm-muted); padding: 0; font: inherit; font-size: 13px; cursor: pointer; }
            .crm-ai-phone-control { display: flex; gap: 8px; }
            .crm-ai-phone-control select { max-width: 150px; border: 1px solid var(--crm-border); border-radius: 10px; background: var(--crm-surface); color: var(--crm-text); padding: 0 8px; }
            .crm-ai-phone-control input { min-width: 0; }
            .crm-ai-feedback { display: inline-flex; align-items: center; align-self: flex-start; gap: 2px; margin-top: 5px; padding: 2px 4px 2px 8px; border: 1px solid var(--crm-border); border-radius: 999px; background: color-mix(in srgb, var(--crm-surface) 88%, var(--crm-bg)); }
            .crm-ai-feedback-label { color: var(--crm-muted); font-size: 10px; font-weight: 500; }
            .crm-ai-feedback button { display: inline-flex; align-items: center; justify-content: center; width: 25px; height: 25px; border: 0; border-radius: 999px; background: transparent; padding: 0; cursor: pointer; font-size: 13px; transition: background .15s ease, transform .15s ease, box-shadow .15s ease; }
            .crm-ai-feedback button:hover { background: color-mix(in srgb, var(--crm-accent) 12%, transparent); transform: scale(1.08); }
            .crm-ai-feedback button.is-selected { background: color-mix(in srgb, var(--crm-accent) 18%, var(--crm-surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--crm-accent) 34%, transparent); }
            .crm-ai-feedback.is-submitted .crm-ai-feedback-label::after { content: " Thanks"; color: var(--crm-accent); }
            .crm-ai-contact-card.is-success {
                border-color: color-mix(in srgb, #059669 35%, var(--crm-border));
            }
            .crm-ai-contact-header {
                display: flex;
                gap: 10px;
                align-items: flex-start;
            }
            .crm-ai-contact-icon {
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                width: 36px;
                height: 36px;
                border-radius: 10px;
                background: color-mix(in srgb, var(--crm-accent) 12%, var(--crm-surface));
                color: var(--crm-accent);
            }
            .crm-ai-contact-icon svg { width: 20px; height: 20px; fill: currentColor; }
            .crm-ai-contact-headings { min-width: 0; }
            .crm-ai-contact-title {
                font-size: 14px;
                font-weight: 600;
                color: var(--crm-text);
                margin: 0;
                line-height: 1.35;
            }
            .crm-ai-contact-hint {
                font-size: 12px;
                color: var(--crm-muted);
                margin: 4px 0 0;
                line-height: 1.45;
            }
            .crm-ai-contact-fields {
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .crm-ai-field {
                display: flex;
                flex-direction: column;
                gap: 4px;
            }
            .crm-ai-field-label {
                font-size: 12px;
                font-weight: 500;
                color: var(--crm-text);
            }
            .crm-ai-required { color: var(--crm-accent); }
            .crm-ai-contact-fields input {
                border: 1px solid var(--crm-border);
                border-radius: 10px;
                background: var(--crm-surface);
            }
            .crm-ai-field input[aria-invalid="true"] {
                border-color: #dc2626;
                box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.12);
            }
            .crm-ai-field-error,
            .crm-ai-contact-form-error {
                font-size: 11px;
                line-height: 1.4;
                color: #dc2626;
                margin: 0;
            }
            .crm-ai-contact-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
            }
            .crm-ai-contact-actions button[type="submit"] {
                flex: 1;
                min-width: 120px;
            }
            .crm-ai-contact-skip {
                border: 0;
                background: transparent;
                color: var(--crm-muted);
                padding: 8px 4px;
                font: inherit;
                font-size: 12px;
                font-weight: 500;
                cursor: pointer;
                text-decoration: underline;
                text-underline-offset: 2px;
            }
            .crm-ai-contact-skip:hover { color: var(--crm-text); }
            .crm-ai-contact-privacy {
                font-size: 11px;
                color: var(--crm-muted);
                margin: 0;
                line-height: 1.4;
            }
            .crm-ai-contact.is-submitting button[type="submit"] {
                opacity: 0.7;
                cursor: wait;
            }
            .crm-ai-contact-success {
                display: flex;
                flex-direction: column;
                align-items: center;
                text-align: center;
                gap: 6px;
                padding: 8px 4px;
            }
            .crm-ai-contact-success-icon {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 40px;
                height: 40px;
                border-radius: 999px;
                background: color-mix(in srgb, #059669 14%, var(--crm-surface));
                color: #059669;
            }
            .crm-ai-contact-success-icon svg { width: 22px; height: 22px; fill: currentColor; }
            .crm-ai-contact-success-title {
                margin: 0;
                font-size: 14px;
                font-weight: 600;
                color: var(--crm-text);
            }
            .crm-ai-contact-success-text {
                margin: 0;
                font-size: 12px;
                color: var(--crm-muted);
                line-height: 1.45;
            }
            .crm-ai-starting {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 8px;
                padding: 24px;
                color: var(--crm-muted);
                font-size: 13px;
            }
            .crm-ai-starting .crm-ai-typing span { width: 6px; height: 6px; }
            @media (prefers-reduced-motion: reduce) {
                .crm-ai-btn, .crm-ai-btn::before, .crm-ai-btn svg, .crm-ai-launcher-label, .crm-ai-launcher-badge.is-visible {
                    animation: none;
                    transition: none;
                }
                .crm-ai-btn:hover, .crm-ai-btn:active { transform: none; }
            }
            @media (max-width: 480px) {
                .crm-ai-panel {
                    left: 0 !important;
                    right: 0 !important;
                    top: auto !important;
                    bottom: 0 !important;
                    width: 100%;
                    height: 100dvh;
                    max-height: 100dvh;
                    border-radius: 0;
                    border: 0;
                    transform: translateY(100%);
                }
                .crm-ai-panel.is-open {
                    transform: translateY(0);
                }
                .crm-ai-sheet-handle { display: block; }
                .crm-ai-btn.is-hidden { opacity: 0; pointer-events: none; transform: scale(0.8); }
                .crm-ai-head { padding-top: max(8px, env(safe-area-inset-top)); }
                .crm-ai-form, .crm-ai-contact {
                    padding-bottom: max(12px, env(safe-area-inset-bottom));
                }
            }
        </style>
        <div class="crm-ai-root" dir="${widgetLocalization.direction()}" lang="${escapeAttr(widgetLocalization.locale())}" data-position="bottom-right" data-theme-defaults="true" data-config-ready="false">
            <button class="crm-ai-btn" type="button" aria-label="${escapeAttr(t("Open support chat"))}" data-i18n-aria-label="Open support chat" aria-expanded="false">
                <svg class="crm-ai-icon-chat" viewBox="0 0 24 24" aria-hidden="true"></svg>
                <svg class="crm-ai-icon-close" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
                <span class="crm-ai-launcher-badge" aria-label="${escapeAttr(t("Unread reply"))}" data-i18n-aria-label="Unread reply"></span>
            </button>
            <div class="crm-ai-launcher-label" aria-hidden="true"></div>
            <section class="crm-ai-panel" role="dialog" aria-label="${escapeAttr(t("Support chat"))}" data-i18n-aria-label="Support chat" aria-modal="true">
                <div class="crm-ai-sheet-handle" aria-hidden="true"></div>
                <header class="crm-ai-head">
                    <div class="crm-ai-head-brand">
                        <div class="crm-ai-head-avatar"><span class="crm-ai-head-initial">S</span></div>
                        <div class="crm-ai-head-info">
                            <div class="crm-ai-head-title">${escapeHtml(t("Support"))}</div>
                            <div class="crm-ai-head-status">
                                <span class="crm-ai-online-dot" aria-hidden="true"></span>
                                <span class="crm-ai-head-sub">${escapeHtml(t("We typically reply instantly"))}</span>
                            </div>
                        </div>
                    </div>
                    <div class="crm-ai-language-control" hidden>
                        <select class="crm-ai-language" hidden aria-label="${escapeAttr(t('Language'))}" data-i18n-aria-label="Language"></select>
                    </div>
                    <button type="button" class="crm-ai-close" aria-label="${escapeAttr(t("Close chat"))}" data-i18n-aria-label="Close chat">
                        <svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>
                    </button>
                </header>
                <div class="crm-ai-msgs" role="log" aria-live="polite" aria-relevant="additions"></div>
                <button type="button" class="crm-ai-new-messages" data-i18n="New messages">${escapeHtml(t("New messages"))} ↓</button>
                <form class="crm-ai-contact" aria-label="${escapeAttr(t("Contact details"))}" data-i18n-aria-label="Contact details"></form>
                <form class="crm-ai-form">
                    <div class="crm-ai-form-row">
                        <input type="text" maxlength="2000" placeholder="Type your message…" autocomplete="off" />
                        <button type="submit" class="crm-ai-send" aria-label="${escapeAttr(t("Send"))}" data-i18n-aria-label="Send">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                        </button>
                    </div>
                </form>
            </section>
        </div>`;
    }
})();
