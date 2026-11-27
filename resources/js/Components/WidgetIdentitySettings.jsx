import { t } from '@/localization';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { useForm, usePage } from '@inertiajs/react';

export default function WidgetIdentitySettings({ bot }) {
    const { auth } = usePage().props;
    const form = useForm({ identity_secret: '' });
    if (!auth.capabilities.configure) return null;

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

    return (
        <section className="space-y-4 rounded-lg bg-white p-6 shadow dark:bg-gray-800">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t('Logged-in visitors')}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
                {t(bot.identity_configured ? 'Identity verification is configured.' : 'Set a signing secret to identify visitors from your website.')}
                {' '}{t('Keep the same secret on your website backend. Never put it in the widget or browser code.')}
            </p>
            <form onSubmit={(event) => {
                event.preventDefault();
                form.put(route('widget.identity.update', bot.id), { preserveScroll: true, onSuccess: () => form.reset() });
            }} className="space-y-3">
                <InputLabel htmlFor="identity_secret" value={t('Identity signing secret')} />
                <TextInput id="identity_secret" type="password" autoComplete="new-password" className="block w-full" value={form.data.identity_secret} onChange={(event) => form.setData('identity_secret', event.target.value)} />
                <InputError message={form.errors.identity_secret} />
                <p className="text-xs text-gray-500 dark:text-gray-400">{t('Use at least 32 characters. Copy your new secret to your backend before saving. Saving replaces the previous secret and invalidates its tokens.')}</p>
                <div className="flex flex-wrap gap-2">
                    <SecondaryButton type="button" onClick={() => form.setData('identity_secret', Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join(''))}>{t('Generate')}</SecondaryButton>
                    <SecondaryButton type="button" disabled={!form.data.identity_secret} onClick={() => navigator.clipboard.writeText(form.data.identity_secret)}>{t('Copy')}</SecondaryButton>
                    <PrimaryButton disabled={form.processing || !form.data.identity_secret}>{t('Save secret')}</PrimaryButton>
                </div>
                {form.recentlySuccessful && <p role="status" className="text-sm text-green-700 dark:text-green-400">{t('Identity signing secret saved.')}</p>}
            </form>
            <details className="text-sm">
                <summary className="cursor-pointer font-medium">{t('Connect your website')}</summary>
                <p className="mt-3 text-gray-500 dark:text-gray-400">{t('Issue HS256 tokens from your authenticated backend. The subject must be a stable user ID unique within this bot. Maximum lifetime is 15 minutes. Refresh tokens through the callback below.')}</p>
                <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-gray-950 p-4 text-xs text-gray-100">{serverExample}</pre>
                <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-gray-950 p-4 text-xs text-gray-100">{browserExample}</pre>
                <p className="mt-3 text-gray-500 dark:text-gray-400">{t('Enable “Requires logged-in user” on the webhook integration. Its bearer token authenticates Corebot; identity.user_id identifies the visitor. Your endpoint must authorize that user for each action.')}</p>
            </details>
        </section>
    );
}
