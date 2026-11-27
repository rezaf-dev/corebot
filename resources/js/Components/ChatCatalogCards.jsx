function webUrl(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
    try {
        const url = new URL(value);
        return url.username || url.password ? null : url.href;
    } catch {
        return null;
    }
}

export default function ChatCatalogCards({ catalogs }) {
    if (!Array.isArray(catalogs)) return null;
    return (
        <div className="mt-3 space-y-3">
            {catalogs.slice(0, 3).filter((catalog) => catalog.type === 'catalog' && Array.isArray(catalog.items)).map((catalog, index) => (
                <section key={index} className="space-y-2">
                    {catalog.title && <p className="text-sm font-semibold">{catalog.title}</p>}
                    {catalog.items.slice(0, 12).map((item, itemIndex) => {
                        const image = webUrl(item.image_url);
                        const url = webUrl(item.url);
                        return (
                            <article key={itemIndex} className="flex gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                                {image && <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-24 w-16 shrink-0 rounded object-cover" />}
                                <div className="min-w-0 space-y-1 break-words text-sm">
                                    <p className="font-semibold">{item.title}</p>
                                    {item.subtitle && <p className="text-gray-500 dark:text-gray-400">{item.subtitle}</p>}
                                    {item.description && <p>{item.description}</p>}
                                    {item.price && <p className="font-semibold">{item.price}</p>}
                                    {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block font-medium text-indigo-600 underline dark:text-indigo-400">{item.button_label || item.title}</a>}
                                </div>
                            </article>
                        );
                    })}
                </section>
            ))}
        </div>
    );
}
