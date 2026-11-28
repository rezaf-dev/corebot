<?php

namespace App\Services\Conversations;

use App\Models\ChatConversation;

class ConversationLanguageResolver
{
    public function consume(ChatConversation $conversation, string $text, bool $complete = true): ?string
    {
        $text = ltrim($text);
        $prefix = '[language:';

        if (! $complete && (str_starts_with($prefix, $text) || (str_starts_with($text, $prefix) && ! str_contains($text, "\n") && strlen($text) < 80))) {
            return null;
        }

        if (! preg_match('/^\[language:([^\]\r\n]*)\](?:\r?\n|$)/', $text, $matches)) {
            return str_starts_with($text, $prefix) ? (str_contains($text, "\n") ? substr($text, strpos($text, "\n") + 1) : '') : $text;
        }

        $language = strtolower(trim($matches[1]));
        if ($language !== 'keep' && strlen($language) <= 32 && preg_match('/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/', $language)) {
            ChatConversation::query()->whereKey($conversation->id)
                ->where('language', $conversation->language)
                ->where('language_detected', $conversation->language_detected)
                ->update(['language' => $language, 'language_detected' => true]);
            $conversation->refresh();
        }

        return substr($text, strlen($matches[0]));
    }
}
