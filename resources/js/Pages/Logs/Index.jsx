import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import Modal from '@/Components/Modal';
import Pagination from '@/Components/Pagination';
import { t } from '@/localization';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

const field = 'rounded-lg border-gray-300 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';
const button = 'rounded-lg border border-gray-300 px-4 py-2 text-sm dark:border-gray-700';
const pretty = (value) => {
    if (typeof value === 'string') {
        try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; }
    }
    return JSON.stringify(value, null, 2);
};

export default function Index({ logs, bots, filters }) {
    const { errors } = usePage().props;
    const [selected, setSelected] = useState(null);
    const [busy, setBusy] = useState(false);
    const [form, setForm] = useState(filters);
    const type = filters.type;
    const change = (key) => (event) => setForm({ ...form, [key]: event.target.value });
    const outcome = (log) => log.error || log.error_message ? 'Error' : type === 'integrations' && !log.completed_at && !log.response_status ? 'Pending' : 'Success';
    const submit = (event) => {
        event.preventDefault();
        router.get(route('logs.index'), { ...form, page: 1 }, {
            preserveState: true,
            onStart: () => { setBusy(true); setSelected(null); },
            onFinish: () => setBusy(false),
        });
    };
    return (
        <AuthenticatedLayout header={<h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('Logs')}</h1>}>
            <Head title={t('Logs')} />
            <div className="space-y-6 p-4 text-gray-900 dark:text-gray-100 sm:p-6">
                <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
                    <label className="flex flex-col gap-1 text-xs">{t('Log type')}<select className={field} value={form.type || 'integrations'} onChange={change('type')}><option value="integrations">{t('Integration actions')}</option><option value="knowledge">{t('Knowledge')}</option><option value="ai">{t('AI usage')}</option></select></label>
                    <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">{t('Search')}<input type="search" className={field} maxLength={200} value={form.search || ''} onChange={change('search')} /></label>
                    <label className="flex flex-col gap-1 text-xs">{t('Bot')}<select className={field} value={form.bot_id || ''} onChange={change('bot_id')}><option value="">{t('All bots')}</option>{bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.name}</option>)}</select></label>
                    <label className="flex flex-col gap-1 text-xs">{t('Conversation')}<input type="number" min="1" className={`${field} w-28`} value={form.conversation_id || ''} onChange={change('conversation_id')} /></label>
                    {form.type !== 'knowledge' && <label className="flex flex-col gap-1 text-xs">{t('Outcome')}<select className={field} value={form.outcome || ''} onChange={change('outcome')}><option value="">{t('All')}</option><option value="success">{t('Success')}</option><option value="error">{t('Error')}</option>{form.type !== 'ai' && <option value="pending">{t('Pending')}</option>}</select></label>}
                    <label className="flex flex-col gap-1 text-xs">{t('From')}<input type="date" className={field} value={form.from || ''} onChange={change('from')} /></label>
                    <label className="flex flex-col gap-1 text-xs">{t('To')}<input type="date" className={field} value={form.to || ''} onChange={change('to')} /></label>
                    <button className={button} disabled={busy}>{t(busy ? 'Loading...' : 'Apply')}</button>
                    <Link className={button} href={route('logs.index')} >{t('Reset')}</Link>
                </form>
                {Object.entries(errors || {}).map(([key, value]) => <p role="alert" className="text-sm text-red-600" key={key}>{value}</p>)}
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
                    <table className="w-full text-start text-sm">
                        <thead className="bg-gray-50 text-start dark:bg-gray-800"><tr>{['Time', 'Action', 'Bot', 'Conversation', 'Outcome', 'HTTP status', 'Duration', 'Details'].map((heading) => <th className="whitespace-nowrap px-4 py-3 text-start font-medium" key={heading}>{t(heading)}</th>)}</tr></thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                            {logs.data.map((log) => <tr key={log.id}>
                                <td className="whitespace-nowrap px-4 py-3">{new Date(log.created_at).toLocaleString()}</td>
                                <td className="max-w-xs truncate px-4 py-3">{log.integration?.name || log.tool_name || log.model || log.query}</td>
                                <td className="px-4 py-3">{log.bot?.name || bots.find((bot) => bot.id === log.bot_id)?.name || `#${log.bot_id}`}</td>
                                <td className="px-4 py-3">{log.conversation_id ? <Link className="text-indigo-600 dark:text-indigo-400" href={route('conversations.show', log.conversation_id)}>#{log.conversation_id}</Link> : '—'}</td>
                                <td className={`px-4 py-3 ${outcome(log) === 'Error' ? 'text-red-600 dark:text-red-400' : ''}`}>{t(outcome(log))}</td>
                                <td className="px-4 py-3">{log.response_status ?? '—'}</td>
                                <td className="whitespace-nowrap px-4 py-3">{log.duration_ms != null ? `${log.duration_ms} ms` : '—'}</td>
                                <td className="px-4 py-3"><button className="text-indigo-600 dark:text-indigo-400" onClick={() => setSelected(log)}>{t('View')}</button></td>
                            </tr>)}
                            {!logs.data.length && <tr><td colSpan={8} className="p-10 text-center text-gray-500">{t('No logs found.')}</td></tr>}
                        </tbody>
                    </table>
                </div>
                <Pagination links={logs.links} meta={logs} />
            </div>
            <Modal show={!!selected} onClose={() => setSelected(null)} maxWidth="3xl">
                <div className="flex items-center justify-between border-b border-gray-200 p-5 dark:border-gray-700"><h2 className="font-semibold text-gray-900 dark:text-gray-100">{t('Log details')} #{selected?.id}</h2><button className={button} onClick={() => setSelected(null)}>{t('Close')}</button></div>
                <div className="space-y-4 overflow-y-auto p-5 text-gray-900 dark:text-gray-100">
                    {selected && Object.entries(selected).filter(([, value]) => value !== null).map(([key, value]) => <section key={key}><h3 className="mb-1 text-xs font-medium uppercase text-gray-500">{t(key.replaceAll('_', ' '))}</h3><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-xs dark:bg-gray-900">{pretty(value)}</pre></section>)}
                </div>
            </Modal>
        </AuthenticatedLayout>
    );
}
