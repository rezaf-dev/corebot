<?php

namespace App\Support;

class ChatCatalog
{
    /** @return array{type: string, title: string, items: list<array<string, string>>}|null */
    public function fromResponse(string $body): ?array
    {
        $data = json_decode($body, true);
        $catalog = is_array($data) ? ($data['chat'] ?? null) : null;
        if (! is_array($catalog) || ($catalog['type'] ?? null) !== 'catalog' || ! is_array($catalog['items'] ?? null)) {
            return null;
        }
        $items = [];
        foreach (array_slice($catalog['items'], 0, 12) as $item) {
            if (! is_array($item) || ! is_string($item['title'] ?? null) || trim($item['title']) === '') {
                continue;
            }
            $card = ['title' => mb_substr($item['title'], 0, 255)];
            foreach (['subtitle' => 255, 'description' => 1000, 'price' => 100, 'button_label' => 100] as $key => $limit) {
                if (is_string($item[$key] ?? null)) {
                    $card[$key] = mb_substr($item[$key], 0, $limit);
                }
            }
            foreach (['url', 'image_url'] as $key) {
                $url = $item[$key] ?? null;
                if (is_string($url) && strlen($url) <= 2000 && filter_var($url, FILTER_VALIDATE_URL)
                    && in_array(strtolower(parse_url($url, PHP_URL_SCHEME) ?: ''), ['http', 'https'], true)
                    && parse_url($url, PHP_URL_USER) === null && parse_url($url, PHP_URL_PASS) === null) {
                    $card[$key] = $url;
                }
            }
            $items[] = $card;
        }
        if ($items === []) {
            return null;
        }

        return ['type' => 'catalog', 'title' => is_string($catalog['title'] ?? null) ? mb_substr($catalog['title'], 0, 255) : '', 'items' => $items];
    }
}
