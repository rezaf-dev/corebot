const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(require('node:path').resolve(__dirname, '../../public/widget.js'), 'utf8');
const slice = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const context = vm.createContext({ identityRevision: 0, URL });
vm.runInContext(slice('function escapeHtml(', 'function sanitizeUrl(') + slice('function catalogWebUrl(', '/* CATALOG_HELPERS_END */'), context);
const html = context.catalogMarkup([{ type: 'catalog', title: '<script>bad</script>', items: [
    { title: '<img onerror="bad">', description: '<b>bad</b>', price: '$19', url: 'javascript:alert(1)', image_url: 'data:image/svg+xml,bad' },
    { title: 'Book', attributes: { Format: '<b>Hardback</b>' }, actions: [{ type: 'reply', label: '<Request>', message: 'Request book [catalog item ID: 65]' }, { type: 'hook', label: 'BAD' }], url: 'https://example.com/book', image_url: 'https://example.com/book.jpg', button_label: 'Read' },
] }]);
assert.ok(!html.includes('<script>'));
assert.ok(!html.includes('<img onerror='));
assert.ok(!html.includes('javascript:'));
assert.ok(!html.includes('data:image'));
assert.ok(html.includes('&lt;b&gt;bad&lt;/b&gt;'));
assert.ok(html.includes('rel="noopener noreferrer"'));
assert.ok(html.includes('referrerpolicy="no-referrer"'));
assert.ok(html.includes('crm-ai-catalog-grid'));
assert.ok(!html.includes('<details'));
assert.ok(html.includes('<div class="crm-ai-catalog-expanded">'));
assert.ok(html.includes('</div><div class="crm-ai-catalog-actions">'));
const minimal = context.catalogMarkup([{ type: 'catalog', items: [{ title: 'Title only' }] }]);
assert.ok(!minimal.includes('<details'));
assert.ok(!minimal.includes('crm-ai-catalog-actions'));
const localized = context.catalogMarkup([{ type: 'catalog', items: [{ title: 'Book', description: 'Description', url: 'https://example.com' }] }], { details: 'Item details', view: 'Open item' });
assert.ok(localized.includes('>Description</p>'));
assert.ok(!localized.includes('<summary'));
assert.ok(localized.includes('>Open item</a>'));
assert.ok(html.includes('&lt;b&gt;Hardback&lt;/b&gt;'));
assert.ok(html.includes('&lt;Request&gt;'));
assert.ok(html.includes('data-reply="Request%20book%20%5Bcatalog%20item%20ID%3A%2065%5D"'));
assert.ok(!html.includes('>BAD<'));
assert.equal(context.catalogWebUrl('https://user:password@example.com'), null);

const noticeCatalog = { type: 'catalog', notice: 'Results do not confirm rights availability.', items: [{ title: 'Book' }] };
const notices = context.catalogMarkup([noticeCatalog, noticeCatalog]);
assert.equal(notices.split('Results do not confirm rights availability.').length - 1, 1, 'repeated catalogs share one notice');
assert.ok(!context.catalogMarkup([noticeCatalog], {}, 'Results do not confirm rights\n availability.').includes('crm-ai-catalog-notice'), 'a notice already in the answer is not repeated');
assert.ok(context.catalogMarkup([noticeCatalog], {}, 'Here are your books.').includes('crm-ai-catalog-notice'), 'unique notices remain visible');

(async () => {
    let resets = 0;
    const writes = [];
    const token = (sub) => 'head.' + Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.sig';
    const identity = vm.createContext({ identityRevision: 0,
        state: { conversation_id: 1, identity_subject: 'alice' }, identityProvider: async () => token('bob'),
        atob, TextDecoder, crypto: { randomUUID: () => 'new-browser-id' }, storageKey: 'chat',
        sessionStorage: { setItem: (_, value) => writes.push(value) },
        resetConversation: () => { resets++; delete identity.state.conversation_id; },
    });
    vm.runInContext(slice('    async function currentIdentityToken(', '    async function post('), identity);
    assert.equal(await identity.currentIdentityToken(), token('bob'));
    assert.equal(resets, 1);
    assert.equal(identity.state.identity_subject, 'bob');
    assert.equal(identity.state.conversation_id, undefined);
    assert.ok(writes.every((value) => !value.includes('.sig')), 'raw identity tokens never enter storage');
    await identity.currentIdentityToken();
    assert.equal(resets, 1, 'refreshing the same subject preserves conversation');
    identity.identityProvider = () => token('کاربر-۱');
    await identity.currentIdentityToken();
    assert.equal(identity.state.identity_subject, 'کاربر-۱', 'Unicode subjects are decoded as UTF-8');
    identity.identityProvider = () => null;
    await identity.currentIdentityToken();
    assert.equal(resets, 3, 'logout clears conversation');
    assert.equal(identity.state.identity_subject, null);

    let sent;
    const requests = vm.createContext({ identityRevision: 0,
        state: { conversation_id: 3, conversation_token: 'session' }, apiBase: '/api', botKey: 'bot',
        widgetLocalization: { locale: () => 'en' }, currentIdentityToken: async () => token('bob'),
        fetch: async (_, options) => { sent = JSON.parse(options.body); return { ok: true, json: async () => ({}) }; },
    });
    vm.runInContext(slice('    async function post(', '    function startManualMessagePolling('), requests);
    await requests.post('/contact', { conversation_id: 3 });
    assert.equal(sent.identity_token, token('bob'));
    const stream = vm.createContext({ identityRevision: 0,
        ...requests, currentIdentityToken: async () => token('bob'),
        pageContext: () => ({}), renderCatalogs: (_, catalogs) => { stream.catalogs = catalogs; },
        shouldPromptContact: () => false, setBubbleText: () => {}, t: (key) => key, TextDecoder,
        fetch: async (_, options) => {
            sent = JSON.parse(options.body);
            let read = false;
            return { ok: true, body: { getReader: () => ({ read: async () => {
                if (read) return { done: true };
                read = true;
                return { value: new TextEncoder().encode('data: {"type":"meta","catalogs":[{"type":"catalog","items":[{"title":"Book"}]}]}\n\n'), done: false };
            } }) } };
        },
    });
    vm.runInContext(slice('    async function streamMessage(', '    function applyConfig('), stream);
    await stream.streamMessage('Books', {});
    assert.equal(sent.identity_token, token('bob'));
    assert.equal(stream.catalogs[0].items[0].title, 'Book');
    let submit;
    let fallbackCalls = 0;
    const accountSwitch = vm.createContext({
        identityRevision: 0, sessionStorage: { setItem: () => {} }, storageKey: 'chat', form: { addEventListener: (_, handler) => { submit = handler; } },
        isLoading: false, isStarting: false, state: { conversation_id: 1, conversation_token: 'old', last_activity_at: Date.now() }, input: { value: 'Private question' },
        messages: { querySelectorAll: () => [] }, hideSuggestedPrompts: () => {},
        add: () => ({}), scrollToBottom: () => {}, setLoading: () => {}, t: (key) => key,
        streamMessage: async () => {
            accountSwitch.identityRevision++;
            accountSwitch.state.conversation_id = 2;
            throw new TypeError('Network failed during account switch');
        },
        identityChangedError: () => Object.assign(new Error('Changed'), { conversationReset: true, identityChanged: true }),
        post: async () => { fallbackCalls++; },
    });
    vm.runInContext(slice('function widgetSessionExpired(', 'function loadWidgetSession(') + slice("    form.addEventListener('submit',", "    contact.addEventListener('submit',"), accountSwitch);
    await submit({ preventDefault() {} });
    assert.equal(fallbackCalls, 0, 'old messages cannot be replayed as the new account after a stream failure');
    assert.equal(accountSwitch.input.value, 'Private question', 'account change preserves the draft without sending');
    console.log('Widget identity and catalogs passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
