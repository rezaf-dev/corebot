<?php

namespace App\Support;

class ChatCatalog
{
    /** @return array{type: string, title: string, items: list<array<string, mixed>>}|null */
    public function fromResponse(string $body): ?array
    {
        $data = json_decode($body, true);
        $catalog = is_array($data) ? ($data['chat'] ?? null) : null;
        if ($catalog === null && is_array($data['data'] ?? null) && array_is_list($data['data'])) {
            $catalog = ['type' => 'catalog', 'items' => array_values(array_filter($data['data'], fn ($item): bool => is_array($item) && isset($item['catalog_id'])))];
        }
        if (! is_array($catalog) || ($catalog['type'] ?? null) !== 'catalog' || ! is_array($catalog['items'] ?? null)) {
            return null;
        }
        $items = [];
        foreach (array_slice($catalog['items'], 0, 12) as $item) {
            if (! is_array($item) || ! is_string($item['title'] ?? null) || trim($item['title']) === '') {
                continue;
            }
            $card = ['title' => mb_substr($item['title'], 0, 255)];
            $id = $item['id'] ?? $item['catalog_id'] ?? null;
            if ((is_string($id) || is_int($id)) && trim((string) $id) !== '') {
                $card['id'] = mb_substr((string) $id, 0, 100);
            }
            foreach (['subtitle' => 255, 'description' => 1000, 'price' => 100, 'button_label' => 100] as $key => $limit) {
                if (is_string($item[$key] ?? null)) {
                    $card[$key] = mb_substr($item[$key], 0, $limit);
                }
            }
            foreach (['url', 'image_url'] as $key) {
                $url = $item[$key] ?? ($key === 'image_url' ? ($item['cover_image'] ?? null) : null);
                $imageBase = $catalog['image_base_url'] ?? $data['image_base_url'] ?? null;
                if ($key === 'image_url' && is_string($url) && is_string($imageBase)
                    && preg_match('~^[a-zA-Z0-9_/-]+\.[a-zA-Z0-9]+$~D', $url) && ! str_contains($url, '..')) {
                    $url = rtrim($imageBase, '/').'/'.ltrim($url, '/');
                }
                if (is_string($url) && strlen($url) <= 2000 && filter_var($url, FILTER_VALIDATE_URL)
                    && in_array(strtolower(parse_url($url, PHP_URL_SCHEME) ?: ''), ['http', 'https'], true)
                    && parse_url($url, PHP_URL_USER) === null && parse_url($url, PHP_URL_PASS) === null) {
                    $card[$key] = $url;
                }
            }
            $attributes = [];
            foreach (array_slice(is_array($item['attributes'] ?? null) ? $item['attributes'] : [], 0, 6, true) as $label => $value) {
                if (is_string($label) && (is_string($value) || is_numeric($value))) {
                    $attributes[mb_substr($label, 0, 60)] = mb_substr((string) $value, 0, 255);
                }
            }
            if ($attributes !== []) {
                $card['attributes'] = $attributes;
            }
            $actions = [];
            foreach (array_slice(is_array($item['actions'] ?? null) ? $item['actions'] : [], 0, 3) as $action) {
                if (! is_array($action) || ($action['type'] ?? null) !== 'reply'
                    || ! is_string($action['label'] ?? null) || trim($action['label']) === ''
                    || ! is_string($action['message'] ?? null) || trim($action['message']) === '') {
                    continue;
                }
                $reference = isset($card['id']) ? ' [catalog item ID: '.$card['id'].']' : ' [catalog item: '.mb_substr($card['title'], 0, 100).']';
                $actions[] = ['type' => 'reply', 'label' => mb_substr($action['label'], 0, 100), 'message' => mb_substr($action['message'], 0, 350).$reference];
            }
            if ($actions !== []) {
                $card['actions'] = $actions;
            }
            $items[] = $card;
        }
        if ($items === []) {
            return null;
        }

        $result = ['type' => 'catalog', 'title' => is_string($catalog['title'] ?? null) ? mb_substr($catalog['title'], 0, 255) : '', 'items' => $items];
        $notice = $catalog['notice'] ?? $data['notice'] ?? null;
        if (is_string($notice)) {
            $result['notice'] = mb_substr($notice, 0, 1000);
        }

        return $result;
    }
}
