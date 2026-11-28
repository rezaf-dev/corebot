import catalogDocumentation from '../../../CATALOG.md?raw';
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
      const response = await fetch('/chat/identity', {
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

    const serverExample = `// Host app config/services.php:
// 'corebot' => ['identity_secret' => env('COREBOT_IDENTITY_SECRET')]

// Host app routes/web.php:
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\Route;

// Session-authenticated web route.
// Derive the user from the session, never request input.
Route::get('/chat/identity', function (Request $request) {
    $user = $request->user();
    abort_unless($user, 401);
    $encode = fn ($value) => rtrim(strtr(
        base64_encode($value), '+/', '-_'
    ), '=');
    $header = $encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $claims = $encode(json_encode([
        'sub' => (string) $user->getAuthIdentifier(),
        'aud' => '${bot.public_key}',
        'name' => $user->name,
        'email' => $user->email,
        'iat' => time(), 'exp' => time() + 300,
    ]));
    $signature = $encode(hash_hmac('sha256',
        $header.'.'.$claims,
        config('services.corebot.identity_secret'), true
    ));
    return response()->json([
        'token' => $header.'.'.$claims.'.'.$signature
    ])->header('Cache-Control', 'no-store');
});`;

    const identityPrompt = `Connect this website's existing login to Corebot bot ${bot.public_key}.
Use the existing stack and authentication system. Store COREBOT_IDENTITY_SECRET only on the backend; I will provide it separately. Never include secrets in browser code, logs, or source control.
Implement GET /chat/identity using the current authenticated session. Return HTTP 401 when logged out; otherwise return JSON {"token":"<JWT>"} with Cache-Control: no-store. Never take the user ID from request input.
Sign a JWT with HS256 using COREBOT_IDENTITY_SECRET. Claims: sub = stable user ID as a string, aud = "${bot.public_key}", iat = current Unix seconds, exp = iat + 300; optionally name and email. Maximum lifetime is 900 seconds.
Before the widget script loads, configure window.CorebotSettings["${bot.public_key}"].identityToken as an async callback that fetches /chat/identity with same-origin credentials and cache no-store, returns null on 401, throws on other errors, and returns the JSON token on success.
On login, logout, and account switching, call window.Corebot["${bot.public_key}"].setIdentity(theCallback) when the widget is available. Never reuse a previous user's token. Keep the identity route same-origin and restrict access to the existing session.
Add tests for logged-out requests, signed claims, expiry, and account switching. Follow existing project conventions. Explain where to set the backend secret and how to verify the widget recognizes the user.`;
    const webhookPrompt = `Implement a Corebot webhook endpoint in this application using its existing stack and conventions.
${integration ? `Action name: ${integration.name}. Purpose: ${integration.description || 'Confirm the intended business action before implementing it.'}. URL: ${integration.config?.url || '<configure URL>'}. Method: ${integration.config?.method || 'POST'}. Requires logged-in user: ${integration.config?.requires_identity ? 'yes' : 'no'}.` : 'Choose the route and business action for the webhook being configured.'}
Store a dedicated COREBOT_WEBHOOK_TOKEN server-side; I will provide it separately. Require Authorization: Bearer <token> over HTTPS and compare the token securely. Reject missing or invalid tokens. Never trust identity fields until this check passes. This credential authenticates Corebot, not the end user.
Corebot sends JSON: {event:"chatbot.integration", integration:{id,name,type}, bot:{id,name}, conversation:{id,visitor_name,visitor_email,visitor_phone}, identity:null|{user_id,name,email}, arguments:{payload:{...}}}.
For a user-specific action, require identity.user_id, resolve that user in our database, and authorize the requested action and resource ownership. Never use arguments, conversation contact details, name, or email to choose the authenticated user. Do not accept identity.user_id without authenticating the Corebot request.
Validate all action arguments, execute only the intended action, and return a minimal JSON result with a 2xx status on success and an appropriate non-2xx status on failure. Protect duplicate-sensitive operations against repeated execution using the application's existing patterns. Do not return credentials or unnecessary personal data.
Add tests for invalid bearer tokens, missing identity when required, unauthorized users/resources, invalid arguments, and a successful action. Explain how to configure the same bearer token in Corebot and test user-specific actions from a logged-in widget conversation.`;
    const catalogPrompt = `Implement catalog search, cards, and follow-up requests for Corebot bot ${bot.public_key} using this application's existing stack and conventions.
${integration ? `Integration: ${integration.name}. Endpoint: ${integration.config?.url || '<configure URL>'}.` : 'Configure a catalog search integration and only the request operations supported by this application.'}
Follow the implementation contract below. Configure Display catalog cards from response in Corebot. Do not invent storage URLs, availability, prices, or request capabilities. Explain the required Corebot integration settings and verify the complete chat flow.

${catalogDocumentation}`;
    const identity = topic === 'identity';
    const catalog = topic === 'catalog';
    return <Modal show={Boolean(topic)} onClose={onClose} maxWidth="3xl">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-5 dark:border-gray-700">
            <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{t(identity ? 'Connect your website login' : catalog ? 'Catalog setup guide' : 'Webhook setup guide')}</DialogTitle>
            <SecondaryButton type="button" onClick={onClose}>{t('Close')}</SecondaryButton>
        </div>
        <div className="space-y-6 overflow-y-auto p-5 text-sm text-gray-700 dark:text-gray-300">
            {catalog ? <>
                <p>{t('Copy these instructions to your coding agent to implement catalog search, image cards, and requests through chat.')}</p>
                <CopyableCode label="Catalog instructions for your coding agent" value={catalogPrompt} />
            </> : identity ? <>
                <ol className="list-decimal space-y-2 ps-5">
                    <li>{t('Open Logged-in user setup. Copy the automatically generated secret to your website backend as COREBOT_IDENTITY_SECRET, then save. Never put the secret in browser code.')}</li>
                    <li>{t('Give the implementation prompt below to your website developer or coding agent. Provide the secret separately through your backend environment settings.')}</li>
                    <li>{t('Log in on your website and ask the widget who you are. Test logout and account switching too. Secret saved only confirms Corebot configuration, not your website connection.')}</li>
                </ol>
                <CopyableCode label="Prompt for your coding agent" value={identityPrompt} />
                <CopyableCode label="Backend example (Laravel)" value={serverExample} />
                <CopyableCode label="Browser example" value={browserExample} />
            </> : <>
                <ol className="list-decimal space-y-2 ps-5">
                    <li>{t('Add your endpoint URL and describe when the AI should call it.')}</li>
                    <li>{t('For a protected endpoint, set the same bearer token here and on your backend. Your endpoint must validate it. The token is shared across users and stays server-side.')}</li>
                    <li>{t('Enable Requires logged-in user for personal data or actions. Connect website login once per bot; Corebot sends verified identity.user_id separately from AI arguments. Your endpoint must check that user’s permissions.')}</li>
                    <li>{t('Test user-specific webhooks from a logged-in conversation on your website. The dashboard Test button is for webhooks without a user requirement.')}</li>
                </ol>
                <CopyableCode label="Prompt for your coding agent" value={webhookPrompt} />
                <CopyableCode label="Example webhook request body" value={JSON.stringify({ event: 'chatbot.integration', integration: { id: 1, name: 'My orders', type: 'webhook' }, bot: { id: bot.id, name: bot.name }, conversation: { id: 1, visitor_name: 'Alex', visitor_email: 'alex@example.com', visitor_phone: null }, identity: { user_id: 'customer-123', name: 'Alex', email: 'alex@example.com' }, arguments: { payload: {} } }, null, 2)} />
                <CopyableCode label="Optional catalog response" value={JSON.stringify({ chat: { type: 'catalog', title: 'Book catalog', items: [{ id: '1', title: 'The Art of Reading', subtitle: 'Alex Morgan', price: '$19.00', image_url: 'https://example.com/book.jpg', url: 'https://example.com/books/1', button_label: 'View book', attributes: { Format: 'Hardback' }, actions: [{ type: 'reply', label: 'Request this book', message: 'I would like to request The Art of Reading.' }] }] } }, null, 2)} />
                <p>{t('Reply buttons send an item-specific chat message. Configure a matching request integration before offering requests. Corebot remembers displayed item IDs for follow-up questions. Return absolute image URLs, or image_base_url for relative cover paths. Legacy data lists with catalog_id are also supported.')}</p>
                <p>{t('Enable Display catalog cards from response to show up to 12 items. Links and images must use HTTP or HTTPS.')}</p>
            </>}
        </div>
    </Modal>;
}
