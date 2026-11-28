import { t } from '@/localization';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import Modal from '@/Components/Modal';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';
import { DialogTitle } from '@headlessui/react';
import { useForm } from '@inertiajs/react';
import { useState } from 'react';

export default function IntegrationIdentitySettings({ bot, onHelp }) {
    const [open, setOpen] = useState(false);
    const [copyStatus, setCopyStatus] = useState('');
    const form = useForm({ identity_secret: '' });
    const openSetup = () => {
        form.setData('identity_secret', Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join(''));
        setOpen(true);
    };
    const close = () => {
        setOpen(false);
        form.reset();
        form.clearErrors();
        setCopyStatus('');
    };

    return <>
        <div className="my-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-gray-200 p-4 dark:border-gray-700">
            <div className="space-y-1">
                <h4 className="text-sm font-medium text-gray-900 dark:text-white">{t('Logged-in user')} <span className="font-normal text-gray-500 dark:text-gray-400">· {t('Optional')}</span></h4>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t('Let Corebot recognize users signed in on your website.')}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{t(bot.identity_configured ? 'Secret saved' : 'Not configured')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
                <SecondaryButton type="button" onClick={onHelp}>{t('Setup guide')}</SecondaryButton>
                <SecondaryButton type="button" onClick={openSetup}>{t(bot.identity_configured ? 'Replace secret' : 'Set up')}</SecondaryButton>
            </div>
        </div>
        <Modal show={open} onClose={close} closeable={!form.processing} maxWidth="lg">
            <form className="space-y-4 overflow-y-auto p-6" onSubmit={(event) => {
                event.preventDefault();
                form.put(route('bots.integrations.identity.update', bot.id), { preserveScroll: true, onSuccess: close });
            }}>
                <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{t('Logged-in user connection')}</DialogTitle>
                <p className="text-sm text-gray-600 dark:text-gray-300">{t('Your secret is ready. Copy it to your website backend, then save. You can replace it below.')}</p>
                <InputLabel htmlFor="identity_secret" value={t('Signing secret')} />
                <TextInput id="identity_secret" type="password" autoComplete="new-password" required minLength={32} maxLength={255} className="block w-full" value={form.data.identity_secret} onChange={(event) => form.setData('identity_secret', event.target.value)} />
                <InputError message={form.errors.identity_secret} />
                <div className="flex flex-wrap gap-2">
                    <SecondaryButton type="button" disabled={!form.data.identity_secret} onClick={async () => {
                        try { await navigator.clipboard.writeText(form.data.identity_secret); setCopyStatus('Copied'); }
                        catch { setCopyStatus('Copy failed. Select and copy the secret.'); }
                    }}>{t('Copy secret')}</SecondaryButton>
                </div>
                {copyStatus && <p role="status" className="text-sm text-gray-600 dark:text-gray-300">{t(copyStatus)}</p>}
                <p className="text-xs text-gray-500 dark:text-gray-400">{t('Copy your secret before saving. It cannot be viewed again. Replacing it invalidates existing tokens.')}</p>
                <div className="flex flex-wrap justify-end gap-2">
                    <SecondaryButton type="button" disabled={form.processing} onClick={close}>{t('Cancel')}</SecondaryButton>
                    <PrimaryButton disabled={form.processing || !form.data.identity_secret}>{t('Save secret')}</PrimaryButton>
                </div>
            </form>
        </Modal>
    </>;
}
