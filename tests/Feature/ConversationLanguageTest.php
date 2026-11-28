<?php

use App\Models\ApplicationSetting;
use App\Models\Bot;
use App\Models\ChatConversation;
use App\Services\AI\OpenAIService;
use App\Services\Conversations\ConversationLanguageResolver;
use App\Services\Rag\ChatAnswerService;
use App\Services\Rag\SearchResult;
use App\Services\Rag\SemanticSearchService;
use App\Support\Localization;
use Illuminate\Support\Str;
use Laravel\Ai\Responses\Data\Meta;
use Laravel\Ai\Responses\StreamableAgentResponse;
use Laravel\Ai\Streaming\Events\TextDelta;

beforeEach(function () {
    $this->bot = Bot::factory()->create();
    $this->conversation = ChatConversation::factory()->create([
        'bot_id' => $this->bot->id,
        'language' => 'en',
        'public_session_token' => hash('sha256', $this->token = Str::random(64)),
    ]);
});

it('selects and persists language in the main response without a classification request', function (bool $streaming) {
    config(['rag.history_message_limit' => 0]);
    $ai = $this->mock(OpenAIService::class);
    $ai->shouldNotReceive('detectConversationLanguage');
    $this->mock(SemanticSearchService::class)->shouldReceive('searchWithMeta')->times(5)
        ->andReturn(new SearchResult(collect(), confident: false));

    foreach ([
        ['Guten Tag, können Sie mir helfen?', 'de', 'de'],
        ['Could you explain how I can change my account details?', 'keep', 'de'],
        ['Translate this into English: Guten Tag', 'keep', 'de'],
        ['Please reply in Japanese from now on.', 'ja', 'ja'],
        ['Thanks', 'keep', 'ja'],
    ] as [$message, $marker, $expected]) {
        $raw = "[language:{$marker}]\nReply";
        $completion = $ai->shouldReceive($streaming ? 'streamChatCompletion' : 'createChatCompletion')->once()
            ->withArgs(function ($tenant, array $messages, array $options): bool {
                expect($messages[0]['content'])->toContain('unless the visitor explicitly asks', 'Merely writing in another language', '[language:CODE]')
                    ->and($options['purpose'])->toBe('chat_answer');

                return true;
            });
        if ($streaming) {
            $completion->andReturn(new StreamableAgentResponse('test', function () use ($raw) {
                foreach (str_split($raw, 2) as $index => $delta) {
                    yield new TextDelta((string) $index, '1', $delta, time());
                }
            }, new Meta('openai', 'test')));
            $events = implode('', iterator_to_array(app(ChatAnswerService::class)->stream($this->bot, $this->conversation->fresh(), $message)));
            expect($events)->not->toContain('language:');
        } else {
            $completion->andReturn(['choices' => [['message' => ['content' => $raw]]]]);
            $response = app(ChatAnswerService::class)->answer($this->bot, $this->conversation->fresh(), $message);
            expect($response['message'])->toBe('Reply');
        }
        expect($this->conversation->fresh()->language)->toBe($expected)
            ->and($this->conversation->fresh()->language_detected)->toBeTrue()
            ->and($this->conversation->messages()->latest('id')->first()->content)->toBe('Reply');
    }
})->with([false, true]);

it('preserves provisional language for ambiguous messages and saved language on retrieval failure', function () {
    $ai = $this->mock(OpenAIService::class);
    $ai->shouldNotReceive('detectConversationLanguage');
    $ai->shouldReceive('createChatCompletion')->once()->andReturn(['choices' => [['message' => ['content' => "[language:keep]\nReply"]]]]);
    $search = $this->mock(SemanticSearchService::class);
    $search->shouldReceive('searchWithMeta')->once()->andReturn(new SearchResult(collect(), confident: false));
    app(ChatAnswerService::class)->answer($this->bot, $this->conversation, '123');
    expect($this->conversation->fresh()->language_detected)->toBeFalse();

    $this->conversation->update(['language' => 'fa', 'language_detected' => true]);
    $search->shouldReceive('searchWithMeta')->once()->andThrow(new RuntimeException('Unavailable'));
    $response = app(ChatAnswerService::class)->answer($this->bot, $this->conversation, 'Hello');
    expect($response['message'])->toBe(app(Localization::class)->widgetConfig($this->bot, 'fa')['fallback_message'])
        ->and($this->conversation->fresh()->language)->toBe('fa');
});

it('handles missing malformed and incomplete language metadata safely', function (string $raw, string $answer, string $expected) {
    $this->conversation->update(['language' => 'fa', 'language_detected' => true]);
    $result = app(ConversationLanguageResolver::class)->consume($this->conversation, $raw);
    expect($result)->toBe($answer)->and($this->conversation->fresh()->language)->toBe($expected);
})->with([
    'missing' => ['Reply', 'Reply', 'fa'],
    'invalid' => ["[language:../invalid]\nReply", 'Reply', 'fa'],
    'incomplete' => ['[language:de', '', 'fa'],
    'keep' => ["[language:keep]\nReply", 'Reply', 'fa'],
    'variant' => ["[language:zh-hant]\nReply", 'Reply', 'zh-hant'],
]);

it('keeps conversation language independent of widget UI locale selections', function (string $locale, bool $explicit, string $expected) {
    ApplicationSetting::factory()->create(['enabled_locales' => ['en', 'fa'], 'default_locale' => 'en']);
    $this->conversation->update(['language' => 'fa', 'language_detected' => true]);
    $this->mock(ChatAnswerService::class)->shouldReceive('answer')->once()
        ->withArgs(fn ($bot, $conversation) => $conversation->language === $expected)
        ->andReturn(['message' => 'Reply']);
    $this->postJson('/api/public/chat/message', [
        'bot_public_key' => $this->bot->public_key, 'conversation_id' => $this->conversation->id,
        'conversation_token' => $this->token, 'message' => 'Hello', 'locale' => $locale, 'language_changed' => $explicit,
    ])->assertSuccessful();
    expect($this->conversation->fresh()->language)->toBe($expected);
})->with([
    'passive locale' => ['en', false, 'fa'],
    'explicit selector' => ['en', true, 'fa'],
    'disabled selector' => ['tr', true, 'fa'],
]);

it('keeps the UI locale provisional regardless of widget selection at conversation start', function (bool $explicit, string $locale, bool $locked) {
    $response = $this->postJson('/api/public/chat/start', [
        'bot_public_key' => $this->bot->public_key, 'locale' => $locale, 'language_changed' => $explicit,
    ])->assertSuccessful();

    expect(ChatConversation::findOrFail($response->json('conversation_id'))->language_detected)->toBe($locked);
})->with([
    'initial locale' => [false, 'fa', false],
    'selected locale' => [true, 'fa', false],
    'invalid locale' => [true, 'xx', false],
]);

it('translates and caches fallbacks for conversation languages without UI catalogs', function (bool $streaming) {
    ApplicationSetting::factory()->create(['enabled_locales' => ['en'], 'default_locale' => 'en']);
    $ai = $this->mock(OpenAIService::class);
    $ai->shouldNotReceive('detectConversationLanguage');
    $ai->shouldReceive('createChatCompletion')->once()->withArgs(function ($tenant, array $messages): bool {
        expect($messages[0]['content'])->toContain('Translate the supplied support message into language ja');

        return true;
    })->andReturn(['choices' => [['message' => ['content' => '申し訳ありませんが、サポートにお問い合わせください。']]]]);
    $this->mock(SemanticSearchService::class)->shouldReceive('searchWithMeta')->twice()->andThrow(new RuntimeException('Retrieval unavailable'));

    foreach (range(1, 2) as $attempt) {
        $conversation = ChatConversation::factory()->create(['bot_id' => $this->bot->id, 'language' => 'ja', 'language_detected' => true]);
        if ($streaming) {
            $events = implode('', iterator_to_array(app(ChatAnswerService::class)->stream($this->bot, $conversation, 'こんにちは')));
            expect($events)->toContain(json_encode('申し訳ありませんが、サポートにお問い合わせください。'));
        } else {
            $response = app(ChatAnswerService::class)->answer($this->bot, $conversation, 'こんにちは');
            expect($response['message'])->toBe('申し訳ありませんが、サポートにお問い合わせください。');
        }
        expect($conversation->fresh()->language)->toBe('ja');
    }
})->with([false, true]);

it('retains the conversation preference when fallback translation is unavailable', function () {
    $ai = $this->mock(OpenAIService::class);
    $this->conversation->update(['language' => 'de', 'language_detected' => true]);
    $ai->shouldNotReceive('detectConversationLanguage');
    $ai->shouldReceive('createChatCompletion')->once()->andThrow(new RuntimeException('Provider unavailable'));
    $this->mock(SemanticSearchService::class)->shouldReceive('searchWithMeta')->once()->andThrow(new RuntimeException('Unavailable'));

    $response = app(ChatAnswerService::class)->answer($this->bot, $this->conversation, 'Guten Tag');
    expect($response['fallback'])->toBeTrue()
        ->and($response['message'])->toBeString()->not->toBeEmpty()
        ->and($this->conversation->fresh()->language)->toBe('de');
});
