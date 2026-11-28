import { t } from '@/localization';

function webUrl(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
    try {
        const url = new URL(value);
        return url.username || url.password ? null : url.href;
    } catch {
        return null;
    }
}

export default function ChatCatalogCards({ catalogs, onReply }) {
    if (!Array.isArray(catalogs)) return null;
    return (
        <div className="mt-3 space-y-3">
            {catalogs.slice(0, 3).filter((catalog) => catalog.type === 'catalog' && Array.isArray(catalog.items)).map((catalog, index) => (
                <section key={index} className="space-y-2">
                    {catalog.title && <p className="text-sm font-semibold">{catalog.title}</p>}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {catalog.items.slice(0, 12).map((item, itemIndex) => {
                        const image = webUrl(item.image_url);
                        const url = webUrl(item.url);
                        return (
                            <article key={itemIndex} className="grid content-start gap-2 rounded-lg border border-gray-200 p-2.5 dark:border-gray-700">
                                <div dir="auto" className="flex items-start gap-2.5">
                                    {image && <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-16 w-11 shrink-0 rounded object-contain" />}
                                    <div className="min-w-0 space-y-0.5 break-words text-sm">
                                        <p className="font-semibold leading-snug">{item.title}</p>
                                        {item.subtitle && <p className="text-xs text-gray-500 dark:text-gray-400">{item.subtitle}</p>}
                                        {item.price && <p className="font-semibold">{item.price}</p>}
                                    </div>
                                </div>
                                {(item.description || Object.keys(item.attributes || {}).length > 0) && <details dir="auto" className="min-w-0 break-words text-xs">
                                    <summary className="min-h-8 cursor-pointer content-center text-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-gray-400">{t('Details')}</summary>
                                    <div className="space-y-2 pt-1">
                                        {item.description && <p>{item.description}</p>}
                                        {item.attributes && <dl className="space-y-1">{Object.entries(item.attributes).slice(0, 6).map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1"><dt className="text-gray-500 dark:text-gray-400">{label}</dt><dd>{value}</dd></div>)}</dl>}
                                    </div>
                                </details>}
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    {Array.isArray(item.actions) && item.actions.filter((action) => action.type === 'reply').slice(0, 3).map((action, index) => <button key={index} type="button" disabled={!onReply} onClick={() => onReply?.(action.message)} className="min-h-9 rounded border border-gray-300 px-2.5 py-1.5 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60 dark:border-gray-600">{action.label}</button>)}
                                    {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center px-2.5 py-1.5 font-medium text-indigo-600 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-400">{item.button_label || t('View item')}</a>}
                                </div>
                            </article>
                        );
                    })}
                    </div>
                    {catalog.notice && <p className="text-xs text-gray-500 dark:text-gray-400">{catalog.notice}</p>}
                </section>
            ))}
        </div>
    );
}
