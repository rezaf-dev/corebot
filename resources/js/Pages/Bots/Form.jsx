import { t } from '@/localization';
import BotPromptGuide from '@/Components/BotPromptGuide';
import Checkbox from '@/Components/Checkbox';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import BotIntegrationsSection from '@/Components/BotIntegrationsSection';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';

export default function Form({ bot, widgetSnippet = null, integrationTypes = [] }) {
    const isEditing = Boolean(bot);
    const [advancedOpen, setAdvancedOpen] = useState(false);

    const { data, setData, post, put, processing, errors, recentlySuccessful } = useForm({
        name: bot?.name || '',
        status: bot?.status || 'active',
        welcome_message: bot?.welcome_message || '',
        fallback_message: bot?.fallback_message || '',
        system_prompt: bot?.system_prompt || '',
        allowed_domains: (bot?.allowed_domains || []).join('\n'),
        temperature: bot?.temperature ?? '0.20',
        max_context_chunks: bot?.max_context_chunks ?? 6,
        similarity_threshold: bot?.similarity_threshold ?? '0.550',
        contact_fields: bot?.contact_fields ?? ['name', 'email'],
        contact_required: bot?.contact_required ?? ['email'],
        notification_email: bot?.notification_email || '',
        collect_contact_on_start: bot?.collect_contact_on_start ?? false,
    });

    useEffect(() => {
        if (Object.keys(errors).length) setAdvancedOpen(true);
    }, [errors]);

    const submit = (e) => {
        e.preventDefault();
        if (isEditing) {
            put(route('bots.update', bot.id), { preserveScroll: true });
            return;
        }

        post(route('bots.store'));
    };

    const embedSnippet = bot ? widgetSnippet : null;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-200">
                            {isEditing ? 'Edit bot' : 'New bot'}
                        </h2>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {isEditing
                                ? 'Update messages, retrieval settings, and where the widget may run.'
                                : 'Create a bot, then add knowledge sources and embed the chat widget.'}
                        </p>
                    </div>
                    <Link
                        href={route('bots.index')}
                        className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold normal-case tracking-normal text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-gray-500 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                    >{t("Back to bots")}</Link>
                </div>
            }
        >
            <Head title={isEditing ? t("Edit :name", { name: bot.name }) : t("New bot")} />

            <div className="mx-auto max-w-4xl space-y-6 p-6">
            <form onSubmit={submit} className="space-y-6">
                {isEditing && embedSnippet && (
                    <EmbedSnippetCard snippet={embedSnippet} publicKey={bot.public_key} />
                )}

                <section className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
                    <SectionHeading
                        title={t("Basics")}
                        description={t("Name and availability for this bot.")}
                    />
                    <div className="mt-5 grid gap-5 sm:grid-cols-2">
                        <FormField
                            id="name"
                            label={t("Bot name")}
                            value={data.name}
                            onChange={(value) => setData('name', value)}
                            error={errors.name}
                            placeholder={t("Support assistant")}
                        />
                        <div>
                            <InputLabel htmlFor="status" value={t("Status")} />
                            <select
                                id="status"
                                value={data.status}
                                onChange={(e) => setData('status', e.target.value)}
                                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:focus:border-indigo-600 dark:focus:ring-indigo-600"
                            >
                                <option value="active">{t("Active")}</option>
                                <option value="inactive">{t("Inactive")}</option>
                            </select>
                            <InputError message={errors.status} className="mt-1" />
                        </div>
                    </div>
                </section>

                <section className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
                    <SectionHeading
                        title={t("Security")}
                        description={t("Restrict the widget to specific hostnames. Leave empty to allow any domain.")}
                    />
                    <TextAreaField
                        id="allowed_domains"
                        label={t("Allowed domains")}
                        value={data.allowed_domains}
                        onChange={(value) => setData('allowed_domains', value)}
                        error={errors.allowed_domains}
                        rows={4}
                        placeholder={t("app.example.com\ncrm.example.com")}
                        hint={t("One domain per line. Subdomains must be listed explicitly.")}
                        mono
                    />
                </section>

                <div className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
                    <button type="button" aria-expanded={advancedOpen} aria-controls="advanced-bot-settings" onClick={() => setAdvancedOpen(!advancedOpen)} className="flex w-full items-center justify-between text-start font-semibold">
                        {t('Advanced settings')} <span aria-hidden="true">{advancedOpen ? '−' : '+'}</span>
                    </button>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('Default messages and AI behavior are ready to use.')}</p>
                </div>
                <div id="advanced-bot-settings" hidden={!advancedOpen} className="space-y-6">
                    <section className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
                        <SectionHeading
                            title={t("Messages")}
                            description={t("What visitors see when the chat opens and when the bot cannot answer.")}
                        />
                        <div className="mt-5 space-y-5">
                            <FormField
                                id="welcome_message"
                                label={t("Welcome message")}
                                value={data.welcome_message}
                                onChange={(value) => setData('welcome_message', value)}
                                error={errors.welcome_message}
                                placeholder={t("Hi! How can I help you today?")}
                            />
                            <FormField
                                id="fallback_message"
                                label={t("Fallback message")}
                                value={data.fallback_message}
                                onChange={(value) => setData('fallback_message', value)}
                                error={errors.fallback_message}
                                hint={t("Shown when the bot cannot answer from knowledge.")}
                            />
                            <TextAreaField
                                id="system_prompt"
                                label={t("Master prompt")}
                                labelAction={<BotPromptGuide />}
                                value={data.system_prompt}
                                onChange={(value) => setData('system_prompt', value)}
                                error={errors.system_prompt}
                                rows={8}
                                hint={t("Instructions that shape tone, scope, and safety for every reply.")}
                            />
                        </div>
                    </section>

                    <section className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
                        <SectionHeading
                            title={t("Retrieval")}
                            description={t("Tune how aggressively the bot pulls context from your knowledge base.")}
                        />
                        <div className="mt-5 space-y-6">
                            <RangeField
                                id="temperature"
                                label={t("Temperature")}
                                value={Number(data.temperature)}
                                min={0}
                                max={1}
                                step={0.05}
                                onChange={(value) => setData('temperature', value.toFixed(2))}
                                error={errors.temperature}
                                hint={t("Higher values are more creative; lower values stay closer to retrieved context.")}
                            />
                            <RangeField
                                id="similarity_threshold"
                                label={t("Similarity threshold")}
                                value={Number(data.similarity_threshold)}
                                min={0}
                                max={1}
                                step={0.05}
                                onChange={(value) => setData('similarity_threshold', value.toFixed(3))}
                                error={errors.similarity_threshold}
                                hint={t("Minimum relevance score for a knowledge chunk to be included.")}
                            />
                            <div>
                                <InputLabel htmlFor="max_context_chunks" value={t("Max context chunks")} />
                                <TextInput
                                    id="max_context_chunks"
                                    type="number"
                                    min={1}
                                    max={12}
                                    value={data.max_context_chunks}
                                    onChange={(e) => setData('max_context_chunks', e.target.value)}
                                    className="mt-1 block w-full sm:max-w-xs"
                                />
                                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("Number of knowledge chunks sent to the model (1–12).")}</p>
                                <InputError message={errors.max_context_chunks} className="mt-1" />
                            </div>
                        </div>
                    </section>

                    <section className="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
                        <SectionHeading
                            title={t("Lead capture and handover")}
                            description={t("Collect visitor contact details and notify your team about new leads and conversations handed over to a human.")}
                        />
                        <div className="mt-5 space-y-5">
                            <FormField
                                id="notification_email"
                                label={t("Notification email")}
                                value={data.notification_email}
                                onChange={(value) => setData('notification_email', value)}
                                error={errors.notification_email}
                                placeholder={t("sales@example.com")}
                                hint={t("Receives emails for new leads and when a conversation is handed over to a human. Leave blank to disable both notifications.")}
                            />
                            <ContactFieldGroup
                                label={t("Fields to collect")}
                                fields={data.contact_fields}
                                required={data.contact_required}
                                onChangeFields={(fields) => setData('contact_fields', fields)}
                                onChangeRequired={(required) => setData('contact_required', required)}
                                errors={errors}
                            />
                            <label className="flex items-start gap-3">
                                <Checkbox
                                    checked={data.collect_contact_on_start}
                                    onChange={(e) => setData('collect_contact_on_start', e.target.checked)}
                                />
                                <span>
                                    <span className="block text-sm font-medium text-gray-900 dark:text-white">{t("Prompt on chat open")}</span>
                                    <span className="block text-xs text-gray-500 dark:text-gray-400">{t("Show the contact form when the visitor opens the widget (if details are not already known).")}</span>
                                </span>
                            </label>
                        </div>
                    </section>

                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <PrimaryButton disabled={processing}>
                        {processing ? t("Saving…") : isEditing ? t("Save changes") : t("Create bot")}
                    </PrimaryButton>
                    <Link
                        href={route('bots.index')}
                        className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold normal-case tracking-normal text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-gray-500 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                    >{t("Cancel")}</Link>
                    {recentlySuccessful && (
                        <span className="text-sm text-emerald-600 dark:text-emerald-400">{t("Saved.")}</span>
                    )}
                </div>
            </form>

            {isEditing && (
                <BotIntegrationsSection integrationTypes={integrationTypes} />
            )}
            </div>
        </AuthenticatedLayout>
    );
}

function EmbedSnippetCard({ snippet, publicKey }) {
    const [copied, setCopied] = useState(false);

    const copySnippet = async () => {
        try {
            await navigator.clipboard.writeText(snippet);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            window.prompt(t('Copy this embed code:'), snippet);
        }
    };

    return (
        <section className="rounded-lg border border-indigo-100 bg-indigo-50 p-6 dark:border-indigo-900/50 dark:bg-indigo-950/30">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white">{t("Embed widget")}</h3>
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{t("Add this script before")}{' '}<code className="text-xs">{t("&lt;/body&gt;")}</code>{' '}{t("on sites listed in allowed domains.")}</p>
                    <p className="mt-2 font-mono text-xs text-gray-500 dark:text-gray-400">{t("Public key:")}{' '}{publicKey}</p>
                </div>
                <SecondaryButton type="button" onClick={copySnippet} className="!normal-case !tracking-normal">
                    {copied ? t("Copied") : t("Copy snippet")}
                </SecondaryButton>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-lg bg-gray-950 p-4 text-sm text-gray-100">{snippet}</pre>
        </section>
    );
}

function SectionHeading({ title, description }) {
    return (
        <div>
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t(description)}</p>
        </div>
    );
}

function FormField({ id, label, value, onChange, error, placeholder, hint }) {
    return (
        <div>
            <InputLabel htmlFor={id} value={t(label)} />
            <TextInput
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="mt-1 block w-full"
                placeholder={placeholder}
            />
            {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(hint)}</p>}
            <InputError message={error} className="mt-1" />
        </div>
    );
}

function TextAreaField({ id, label, labelAction, value, onChange, error, rows = 4, placeholder, hint, mono = false }) {
    return (
        <div>
            <div className="flex items-center gap-1">
                <InputLabel htmlFor={id} value={t(label)} />
                {labelAction}
            </div>
            <textarea
                id={id}
                rows={rows}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className={
                    'mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:focus:border-indigo-600 dark:focus:ring-indigo-600 ' +
                    (mono ? 'font-mono text-sm' : '')
                }
            />
            {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(hint)}</p>}
            <InputError message={error} className="mt-1" />
        </div>
    );
}

const CONTACT_FIELD_OPTIONS = [
    { id: 'name', label: 'Name' },
    { id: 'email', label: 'Email' },
    { id: 'phone', label: 'Phone' },
];

function ContactFieldGroup({ label, fields, required, onChangeFields, onChangeRequired, errors }) {
    const toggleField = (fieldId, checked) => {
        const next = checked ? [...fields, fieldId] : fields.filter((f) => f !== fieldId);
        onChangeFields([...new Set(next)]);
        if (!checked) {
            onChangeRequired(required.filter((f) => f !== fieldId));
        }
    };

    const toggleRequired = (fieldId, checked) => {
        if (!fields.includes(fieldId)) return;
        onChangeRequired(checked ? [...new Set([...required, fieldId])] : required.filter((f) => f !== fieldId));
    };

    return (
        <div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t(label)}</p>
            <div className="mt-3 space-y-3">
                {CONTACT_FIELD_OPTIONS.map((option) => (
                    <div key={option.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-gray-100 px-4 py-3 dark:border-gray-700">
                        <label className="flex flex-1 items-center gap-3">
                            <Checkbox
                                checked={fields.includes(option.id)}
                                onChange={(e) => toggleField(option.id, e.target.checked)}
                            />
                            <span className="text-sm font-medium text-gray-900 dark:text-white">{t(option.label)}</span>
                        </label>
                        {fields.includes(option.id) && (
                            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                                <Checkbox
                                    checked={required.includes(option.id)}
                                    onChange={(e) => toggleRequired(option.id, e.target.checked)}
                                />{t("Required")}</label>
                        )}
                    </div>
                ))}
            </div>
            <InputError message={errors.contact_fields || errors.contact_required} className="mt-2" />
        </div>
    );
}

function RangeField({ id, label, value, min, max, step, onChange, error, hint }) {
    return (
        <div>
            <div className="flex items-center justify-between gap-4">
                <InputLabel htmlFor={id} value={t(label)} />
                <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-sm text-gray-800 dark:bg-gray-900 dark:text-gray-200">
                    {value}
                </span>
            </div>
            <input
                id={id}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => onChange(Number(e.target.value))}
                className="mt-3 w-full accent-indigo-600"
            />
            {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(hint)}</p>}
            <InputError message={error} className="mt-1" />
        </div>
    );
}
