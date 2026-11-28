import { t } from '@/localization';
import IntegrationDocumentation from '@/Components/IntegrationDocumentation';
import IntegrationIdentitySettings from '@/Components/IntegrationIdentitySettings';
import Modal from '@/Components/Modal';
import { DialogTitle } from '@headlessui/react';
import Checkbox from '@/Components/Checkbox';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';

const EMPTY_INTEGRATION = {
    type: 'webhook',
    name: '',
    description: '',
    enabled: true,
    allowed_domains: '',
    config: { url: '', method: 'POST', to_email: '', subject: '', requires_identity: false, display_response: false },
    credentials: { bearer_token: '' },
};

export default function BotIntegrationsSection({ integrationTypes }) {
    const { errors, bot, auth } = usePage().props;
    const integrations = bot?.integrations ?? [];
    const [editingId, setEditingId] = useState(null);
    const [help, setHelp] = useState(null);

    const form = useForm({ ...EMPTY_INTEGRATION });

    const startCreate = () => {
        form.clearErrors();
        setEditingId('new');
        form.reset();
        form.setData({ ...EMPTY_INTEGRATION });
    };

    const startEdit = (integration) => {
        form.clearErrors();
        setEditingId(integration.id);
        form.setData({
            type: integration.type,
            name: integration.name,
            description: integration.description || '',
            enabled: integration.enabled,
            allowed_domains: (integration.allowed_domains || []).join('\n'),
            config: {
                url: integration.config?.url || '',
                method: integration.config?.method || 'POST',
                to_email: integration.config?.to_email || '',
                subject: integration.config?.subject || '',
                requires_identity: Boolean(integration.config?.requires_identity),
                display_response: Boolean(integration.config?.display_response),
            },
            credentials: { bearer_token: '' },
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        form.reset();
        form.clearErrors();
    };

    const submit = (e) => {
        e.preventDefault();

        if (editingId === 'new') {
            form.post(route('bots.integrations.store', bot.id), {
                preserveScroll: true,
                onSuccess: cancelEdit,
            });
            return;
        }

        form.put(route('bots.integrations.update', [bot.id, editingId]), {
            preserveScroll: true,
            onSuccess: cancelEdit,
        });
    };

    const remove = (integration) => {
        if (!window.confirm(t("Remove integration \":name\"?", { name: integration.name }))) {
            return;
        }

        router.delete(route('bots.integrations.destroy', [bot.id, integration.id]), {
            preserveScroll: true,
        });
    };

    const testConnection = (integration) => {
        router.post(route('bots.integrations.test', [bot.id, integration.id]), {}, { preserveScroll: true });
    };

    const showUrl = ['webhook', 'http_get'].includes(form.data.type);
    const showEmail = form.data.type === 'send_email';
    const showMethod = form.data.type === 'webhook';

    if (!auth.capabilities.configure) return null;

    return (
        <section className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t("Integrations")}</h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("Actions the chatbot can run during conversations (webhooks, leads, email, API queries).")}</p>
                </div>
                {editingId === null && (
                    <SecondaryButton type="button" onClick={startCreate} className="!normal-case !tracking-normal">{t("Add integration")}</SecondaryButton>
                )}
            </div>

            <IntegrationIdentitySettings bot={bot} onHelp={() => setHelp({ topic: 'identity' })} />
            <div className="flex flex-wrap gap-2">
                <SecondaryButton type="button" onClick={() => setHelp({ topic: 'webhook' })}>{t('Webhook setup guide')}</SecondaryButton>
                <SecondaryButton type="button" onClick={() => setHelp({ topic: 'catalog' })}>{t('Catalog setup guide')}</SecondaryButton>
            </div>
            <IntegrationDocumentation bot={bot} topic={help?.topic} integration={help?.integration} onClose={() => setHelp(null)} />

            <InputError message={errors?.integration_test} className="mt-4" />

            {integrations.length === 0 && editingId === null && (
                <p className="mt-5 text-sm text-gray-500 dark:text-gray-400">{t("No integrations yet. Add a webhook, lead capture, email, or API action for the chatbot to use.")}</p>
            )}

            {integrations.length > 0 && (
                <ul className="mt-5 divide-y divide-gray-100 rounded-lg border border-gray-100 dark:divide-gray-700 dark:border-gray-700">
                    {integrations.map((integration) => (
                        <li key={integration.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                            <div>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">
                                    {integration.name}
                                    {!integration.enabled && (
                                        <span className="ms-2 text-xs text-amber-600 dark:text-amber-400">{t("Disabled")}</span>
                                    )}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {integration.type}{integration.config?.requires_identity ? ` · ${t('Requires logged-in user')}` : ''}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {integration.config?.requires_identity ? (
                                    <SecondaryButton type="button" onClick={() => setHelp({ topic: 'webhook', integration })}>{t('How to test')}</SecondaryButton>
                                ) : (
                                    <SecondaryButton type="button" onClick={() => testConnection(integration)} className="!normal-case !tracking-normal">{t("Test")}</SecondaryButton>
                                )}
                                <SecondaryButton type="button" onClick={() => startEdit(integration)} className="!normal-case !tracking-normal">{t("Edit")}</SecondaryButton>
                                <SecondaryButton type="button" onClick={() => remove(integration)} className="!normal-case !tracking-normal">{t("Remove")}</SecondaryButton>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            <Modal show={editingId !== null} onClose={cancelEdit} closeable={!form.processing} maxWidth="2xl">
                <form onSubmit={submit} className="space-y-4 overflow-y-auto p-6">
                    <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{t(editingId === 'new' ? 'Add integration' : 'Edit integration')}</DialogTitle>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <InputLabel htmlFor="integration_type" value={t("Type")} />
                            <select
                                id="integration_type"
                                value={form.data.type}
                                onChange={(e) => form.setData({ ...form.data, type: e.target.value, config: { ...form.data.config, requires_identity: false } })}
                                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                            >
                                {integrationTypes.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {t(option.label)}
                                    </option>
                                ))}
                            </select>
                            <InputError message={form.errors.type} className="mt-1" />
                        </div>
                        <div>
                            <InputLabel htmlFor="integration_name" value={t("Name")} />
                            <TextInput
                                id="integration_name"
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                className="mt-1 block w-full"
                            />
                            <InputError message={form.errors.name} className="mt-1" />
                        </div>
                    </div>

                    <div>
                        <InputLabel htmlFor="integration_description" value={t("Description for the AI")} />
                        <textarea
                            id="integration_description"
                            rows={2}
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                            placeholder={t("Create a sales lead when the visitor asks to be contacted.")}
                        />
                        <InputError message={form.errors.description} className="mt-1" />
                    </div>

                    {(showUrl || form.data.type === 'http_get') && (
                        <div>
                            <InputLabel htmlFor="integration_url" value={t("URL")} />
                            <TextInput
                                id="integration_url"
                                value={form.data.config.url}
                                onChange={(e) => form.setData('config', { ...form.data.config, url: e.target.value })}
                                className="mt-1 block w-full font-mono text-sm"
                                placeholder={
                                    form.data.type === 'http_get'
                                        ? 'https://api.example.com/verify/{recommendation_id}'
                                        : 'https://hooks.example.com/lead'
                                }
                            />
                            {form.data.type === 'http_get' && (
                                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("Use")}{' '}{t("{parameter_name}")}{' '}{t("in the path for values the visitor provides (e.g. recommendation ID).")}</p>
                            )}
                            <InputError message={form.errors['config.url']} className="mt-1" />
                        </div>
                    )}

                    {showEmail && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <InputLabel htmlFor="integration_to_email" value={t("Recipient email")} />
                                <TextInput
                                    id="integration_to_email"
                                    value={form.data.config.to_email}
                                    onChange={(e) => form.setData('config', { ...form.data.config, to_email: e.target.value })}
                                    className="mt-1 block w-full"
                                />
                                <InputError message={form.errors['config.to_email']} className="mt-1" />
                            </div>
                            <div>
                                <InputLabel htmlFor="integration_subject" value={t("Default subject")} />
                                <TextInput
                                    id="integration_subject"
                                    value={form.data.config.subject}
                                    onChange={(e) => form.setData('config', { ...form.data.config, subject: e.target.value })}
                                    className="mt-1 block w-full"
                                />
                            </div>
                        </div>
                    )}

                    {(showUrl || form.data.type === 'http_get') && (
                        <div>
                            <InputLabel htmlFor="integration_bearer" value={t("Bearer token (optional)")} />
                            <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">{t("Authenticates Corebot to your endpoint. Shared across users; your endpoint must validate it.")}</p>
                            <TextInput
                                id="integration_bearer"
                                type="password"
                                value={form.data.credentials.bearer_token}
                                onChange={(e) => form.setData('credentials', { bearer_token: e.target.value })}
                                className="mt-1 block w-full"
                                placeholder={editingId !== 'new' ? t("Leave blank to keep existing") : ''}
                            />
                            <InputError message={form.errors['credentials.bearer_token']} className="mt-1" />
                        </div>
                    )}

                    {showMethod && (
                        <div>
                            <label className="flex items-center gap-3">
                                <Checkbox checked={form.data.config.requires_identity} onChange={(event) => form.setData('config', { ...form.data.config, requires_identity: event.target.checked })} />
                                <span className="text-sm text-gray-900 dark:text-white">{t('Requires logged-in user')}</span>
                            </label>
                            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t('Corebot sends the verified user ID automatically. Your endpoint must check that user’s permissions.')}</p>
                            {form.data.config.requires_identity && !bot.identity_configured && <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-400">{t('Set up Logged-in user in Integrations before using this webhook.')}</p>}
                            <InputError message={form.errors['config.requires_identity']} className="mt-1" />
                        </div>
                    )}
                    {showUrl && (
                        <div className="space-y-3">
                            <label className="flex items-center gap-3">
                                <Checkbox checked={form.data.config.display_response} onChange={(event) => form.setData('config', { ...form.data.config, display_response: event.target.checked })} />
                                <span className="text-sm text-gray-900 dark:text-white">{t('Display catalog cards from response')}</span>
                            </label>
                            <SecondaryButton type="button" onClick={() => setHelp({ topic: 'catalog', integration: { name: form.data.name, config: form.data.config } })}>{t('Catalog setup guide')}</SecondaryButton>
                            <InputError message={form.errors['config.display_response']} className="mt-1" />
                        </div>
                    )}

                    {showUrl && (
                        <details className="space-y-4 text-sm text-gray-700 dark:text-gray-300">
                            <summary className="cursor-pointer font-medium">{t('Advanced settings')}</summary>
                            {showMethod && (
                                <div>
                                    <InputLabel htmlFor="integration_method" value={t("HTTP method")} />
                                    <select
                                        id="integration_method"
                                        value={form.data.config.method}
                                        onChange={(e) => form.setData('config', { ...form.data.config, method: e.target.value })}
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                                    >
                                        <option value="POST">{t("POST")}</option>
                                        <option value="PUT">{t("PUT")}</option>
                                        <option value="PATCH">{t("PATCH")}</option>
                                    </select>
                                </div>
                            )}

                            {(showUrl || form.data.type === 'http_get') && (
                                <div>
                                    <InputLabel htmlFor="integration_allowed_domains" value={t("Allowed domains (optional)")} />
                                    <textarea
                                        id="integration_allowed_domains"
                                        rows={2}
                                        value={form.data.allowed_domains}
                                        onChange={(e) => form.setData('allowed_domains', e.target.value)}
                                        placeholder="api.example.com"
                                        className="mt-1 block w-full font-mono text-sm rounded-md border-gray-300 shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                                    />
                                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("Leave blank to use the endpoint’s domain.")}</p>
                                    <InputError message={form.errors.allowed_domains} className="mt-1" />
                                </div>
                            )}

                        </details>
                    )}

                    <label className="flex items-center gap-3">
                        <Checkbox
                            checked={form.data.enabled}
                            onChange={(e) => form.setData('enabled', e.target.checked)}
                        />
                        <span className="text-sm text-gray-900 dark:text-white">{t("Enabled")}</span>
                    </label>

                    <div className="flex flex-wrap gap-2">
                        <PrimaryButton disabled={form.processing}>
                            {editingId === 'new' ? t("Add integration") : t("Save integration")}
                        </PrimaryButton>
                        <SecondaryButton type="button" disabled={form.processing} onClick={cancelEdit} className="!normal-case !tracking-normal">{t("Cancel")}</SecondaryButton>
                    </div>
                </form>
            </Modal>
        </section>
    );
}
