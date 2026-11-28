import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const widget = fs.readFileSync('public/widget.js', 'utf8');
const helpers = widget.match(/\/\* LOCALIZATION_HELPERS_START \*\/([\s\S]*?)\/\* LOCALIZATION_HELPERS_END \*\//)[1];

const hostDocument = { documentElement: { lang: 'fa-IR' } };
const hostContext = vm.createContext({ document: hostDocument, navigator: { languages: ['tr-TR', 'en'], language: 'tr-TR' } });
vm.runInContext(helpers, hostContext);
const supported = { enabled_locales: ['en', 'fa', 'tr'] };
assert.equal(hostContext.preferredWidgetLocale({}, { locale: 'en' }, supported), 'fa', 'host app language overrides stale widget choice');
assert.equal(hostContext.preferredWidgetLocale({ dataset: { locale: 'TR_tr' } }, {}, supported), 'tr', 'explicit embed locale takes priority and normalizes region');
hostDocument.documentElement.lang = 'de';
assert.equal(hostContext.preferredWidgetLocale({}, { locale: 'fa' }, supported), undefined, 'unsupported host language uses bot default');
hostDocument.documentElement.lang = '';
assert.equal(hostContext.preferredWidgetLocale({}, { locale: 'fa' }, supported), 'fa', 'standalone widget keeps explicit visitor choice');
assert.equal(hostContext.preferredWidgetLocale({}, {}, supported), 'tr', 'browser language is the final automatic fallback');

let observerCallback;
const observed = [];
const requested = [];
const hostState = { locale: 'en', conversation_id: 42 };
const observerContext = vm.createContext({
    MutationObserver: class { constructor(callback) { observerCallback = callback; } observe(target, options) { observed.push({ target, options }); } },
    document: hostDocument, script: { dataset: {} }, state: hostState, storageKey: 'test',
    serverBootstrap: { localization: supported },
    localStorage: { setItem() {} },
    preferredWidgetLocale: hostContext.preferredWidgetLocale,
    loadRemoteConfig(locale) { requested.push(locale); return Promise.resolve({}); },
    applyRemoteConfig() {},
});
vm.runInContext(widget.slice(widget.indexOf('    const hostLanguageObserver ='), widget.indexOf("    languageSelect.addEventListener('change'")), observerContext);
hostDocument.documentElement.lang = 'fa';
observerCallback();
assert.equal(requested.at(-1), 'fa', 'live app language changes reload translated widget config');
assert.equal(hostState.locale, undefined, 'host change clears manual widget override');
assert.equal(hostState.conversation_id, 42, 'language changes preserve conversation');
assert.equal(observed.length, 2, 'observe app language and explicit embed locale');
console.log('Host app language detection and live updates passed.');
