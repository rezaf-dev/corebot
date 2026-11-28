import { t } from '@/localization';
import Modal from '@/Components/Modal';
import SecondaryButton from '@/Components/SecondaryButton';
import { DialogTitle } from '@headlessui/react';
import { useState } from 'react';

export function CopyableCode({ label, value }) {
    const [status, setStatus] = useState('');
    return <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-medium">{t(label)}</h4>
            <SecondaryButton type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(value); setStatus('Copied'); }
                catch { setStatus('Copy failed. Select and copy the text below.'); }
            }}>{t('Copy')}</SecondaryButton>
        </div>
        {status && <p role="status" className="text-xs">{t(status)}</p>}
        <pre tabIndex={0} className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-950 p-4 text-xs text-gray-100">{value}</pre>
    </div>;
}

export default function IntegrationDocumentation({ bot, topic, integration, onClose }) {
    const browserExample = `window.CorebotSettings = {
  ${JSON.stringify(bot.public_key)}: {
    identityToken: async () => {
      const response = await fetch('/your-existing-identity-endpoint', {
        credentials: 'same-origin', cache: 'no-store'
      });
      if (response.status === 401) return null;
      if (!response.ok) throw new Error('Identity unavailable');
      return (await response.json()).token;
    }
  }
};
// Configure before loading the widget script.
// On login, logout, or account switching:
await window.Corebot[${JSON.stringify(bot.public_key)}]
  .setIdentity(window.CorebotSettings[${JSON.stringify(bot.public_key)}].identityToken);`;

    const identityPrompt = `Corebot optional login contract
Bot key: ${bot.public_key}
Use the website's existing identity endpoint and authentication system. Any backend language is supported. The widget embed and webhook connection do not require changes to the app's UI or business logic.
The identity endpoint returns HTTP 401 when logged out, or JSON {"token":"<JWT>"} with Cache-Control: no-store when logged in.
JWT: HS256, signed server-side with the secret from Corebot's Logged-in user setup. Claims: sub = stable user ID as a string, aud = "${bot.public_key}", iat = Unix seconds, exp = iat + 300; optional name and email. Maximum lifetime: 900 seconds. Never expose the signing secret to the browser.
Configure the widget's identityToken callback to fetch that endpoint using the current session. Return null on 401 and the token on success. Call setIdentity with the callback on login, logout, and account switching.
This setup is only needed for integrations that require a logged-in user.`;
    const webhookPrompt = `Corebot webhook contract
${integration ? `Integration: ${integration.name}. URL: ${integration.config?.url || '<your endpoint>'}. Method: ${integration.config?.method || 'POST'}.` : 'Use the endpoint URL and HTTP method configured in Corebot.'}
The host app can use any programming language. Connect an existing compatible webhook; keep the app's UI, framework, and business logic unchanged. Corebot renders the chat and catalog cards in its embedded widget.
Corebot sends JSON with event, integration, bot, conversation, identity, and arguments. Action inputs are under arguments.payload, not at the top level.
If a bearer token is configured, Corebot sends Authorization: Bearer <token>. The endpoint must validate it. Keep the token server-side.
For personal actions, enable Requires logged-in user. Corebot sends identity.user_id separately from action arguments. The endpoint must authorize that user's access; visitor contact details are not authentication.
Return JSON with a 2xx status on success and a non-2xx status on failure. Validate inputs and prevent duplicate submissions for actions that create requests.
If an existing endpoint uses a different contract, report the mismatch instead of rewriting the app.`;
    const catalogResponse = {
        chat: {
            type: 'catalog', title: 'Books',
            notice: 'Results do not confirm availability, pricing, or an order.',
            items: [{
                id: '65', title: 'Our New Baby', description: 'A short book description.',
                image_url: 'https://example.com/covers/65.png',
                url: 'https://example.com/books/65', button_label: 'View book',
                attributes: { Format: 'Hardback' },
                actions: [
                    { type: 'reply', label: 'Ask about this', message: 'Tell me more about Our New Baby.' },
                    { type: 'reply', label: 'Request this book', message: 'I would like to request Our New Baby.' },
                ],
            }],
        },
    };
    const catalogPrompt = `Corebot catalog contract
${integration ? `Integration: ${integration.name}. Endpoint: ${integration.config?.url || '<your endpoint>'}.` : 'Connect the catalog webhook in Corebot Integrations.'}
Any backend language is supported. Embed the Corebot widget and provide compatible webhook responses. Corebot handles image cards, grids, buttons, and conversation context; no host-app UI or framework changes are needed. Report incompatible endpoints rather than modifying the host app.
Enable Display catalog cards from response. For webhooks, search inputs such as query and locale are under arguments.payload. HTTP GET integrations use the configured URL placeholders and arguments.query instead.
Return this JSON shape on a successful response:
${JSON.stringify(catalogResponse, null, 2)}
Cards show a compact cover, title, subtitle, price, and actions. Description and attributes expand under Details. Each item needs a title. Use a stable id for follow-ups and requests. Optional fields: subtitle, description, price (display text), image_url, url, button_label, attributes, actions. Use real public HTTP(S) image and detail URLs. Omit unknown prices and availability.
Existing responses with data:[{catalog_id,title,cover_image,url}] are also supported. For relative cover paths, provide image_base_url in the response; Corebot does not guess storage URLs.
Limits: 12 items per catalog, 3 catalogs per answer, 6 attributes and 3 reply actions per item. Action messages can contain up to 350 characters; Corebot appends the item reference.
Reply buttons send a chat message, not a direct webhook call. Only offer a request action when a matching integration is configured. Describe its accepted item ID field and required inputs in Corebot. Visitors can also ask about an item by title or display order within retained conversation history.
Before submission, collect required inputs and confirm the request. Report success only after the request webhook succeeds. For personal requests, require verified identity and authorize access in the endpoint. Preserve notices; search results do not confirm availability or an order.
Pagination uses the search integration's documented inputs; next_page does not create a button automatically.`;
    const identity = topic === 'identity';
    const catalog = topic === 'catalog';
    return <Modal show={Boolean(topic)} onClose={onClose} maxWidth="3xl">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-5 dark:border-gray-700">
            <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{t(identity ? 'Connect your website login' : catalog ? 'Catalog setup guide' : 'Webhook setup guide')}</DialogTitle>
            <SecondaryButton type="button" onClick={onClose}>{t('Close')}</SecondaryButton>
        </div>
        <div className="space-y-6 overflow-y-auto p-5 text-sm text-gray-700 dark:text-gray-300">
            {catalog ? <>
                <p>{t('Copy this contract for your developer or AI agent. Corebot displays the catalog inside the embedded widget.')}</p>
                <CopyableCode label="Copyable catalog contract" value={catalogPrompt} />
            </> : identity ? <>
                <ol className="list-decimal space-y-2 ps-5">
                    <li>{t('Optional: connect an existing identity endpoint for webhooks that require a logged-in user. Keep the signing secret on your backend.')}</li>
                    <li>{t('Copy the identity contract below for your developer or AI agent. Any backend language is supported.')}</li>
                    <li>{t('Use your identity endpoint URL in the browser example. Check login, logout, and account switching.')}</li>
                </ol>
                <CopyableCode label="Copyable identity contract" value={identityPrompt} />
                <CopyableCode label="Browser example" value={browserExample} />
            </> : <>
                <ol className="list-decimal space-y-2 ps-5">
                    <li>{t('Add your existing endpoint URL, action description, and input schema.')}</li>
                    <li>{t('If your endpoint uses a bearer token, enter it here. It stays server-side.')}</li>
                    <li>{t('For personal actions, enable Requires logged-in user and connect website login. Your endpoint must authorize the user.')}</li>
                    <li>{t('Test public webhooks here and personal actions from a logged-in widget conversation.')}</li>
                </ol>
                <CopyableCode label="Copyable webhook contract" value={webhookPrompt} />
                <CopyableCode label="Example webhook request body" value={JSON.stringify({ event: 'chatbot.integration', integration: { id: 1, name: 'My orders', type: 'webhook' }, bot: { id: bot.id, name: bot.name }, conversation: { id: 1, visitor_name: 'Alex', visitor_email: 'alex@example.com', visitor_phone: null }, identity: { user_id: 'customer-123', name: 'Alex', email: 'alex@example.com' }, arguments: { payload: {} } }, null, 2)} />
            </>}
        </div>
    </Modal>;
}
