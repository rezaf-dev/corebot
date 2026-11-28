<?php

use App\Enums\IntegrationType;
use App\Models\Bot;
use App\Models\BotIntegration;
use App\Models\ChatConversation;
use App\Services\AI\OpenAIService;
use App\Services\Integrations\IntegrationExecutor;
use App\Services\Rag\ChatAnswerService;
use App\Services\Rag\SearchResult;
use App\Services\Rag\SemanticSearchService;
use App\Support\ChatCatalog;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Responses\Data\Meta;
use Laravel\Ai\Responses\StreamableAgentResponse;
use Laravel\Ai\Streaming\Events\TextDelta;
use Symfony\Component\Process\Process;

it('normalizes catalogs and excludes unsafe urls and malformed items', function () {
    $catalog = app(ChatCatalog::class)->fromResponse(json_encode(['chat' => [
        'type' => 'catalog', 'title' => 'Books', 'items' => [
            ['title' => 'Reading', 'price' => '$19', 'url' => 'javascript:alert(1)', 'image_url' => 'data:text/html,evil'],
            ['title' => 'Another', 'url' => 'https://example.com/book', 'image_url' => 'https://example.com/cover.jpg', 'html' => '<script>evil</script>'],
            ['title' => 'Credentials', 'url' => 'https://user:password@example.com'],
            ['title' => []], ['title' => ''],
        ],
    ]]));
    expect($catalog['items'])->toHaveCount(3)
        ->and($catalog['items'][0])->toBe(['title' => 'Reading', 'price' => '$19'])
        ->and($catalog['items'][1])->not->toHaveKey('html')
        ->and($catalog['items'][2])->not->toHaveKey('url');
    expect(app(ChatCatalog::class)->fromResponse('not json'))->toBeNull();
    expect(app(ChatCatalog::class)->fromResponse('{"chat":{"type":"html","items":[]}}'))->toBeNull();
    $large = app(ChatCatalog::class)->fromResponse(json_encode(['chat' => ['type' => 'catalog', 'items' => array_fill(0, 20, ['title' => str_repeat('a', 300)])]]));
    expect($large['items'])->toHaveCount(12)->and(strlen($large['items'][0]['title']))->toBe(255);
});

it('only displays catalogs when configured and the integration succeeded', function (bool $enabled, int $status, int $expected) {
    $bot = Bot::factory()->create();
    $integration = BotIntegration::factory()->webhook()->create([
        'bot_id' => $bot->id, 'tenant_id' => $bot->tenant_id,
        'config' => ['url' => 'https://hooks.example.com/catalog', 'display_response' => $enabled],
    ]);
    $conversation = ChatConversation::factory()->create(['bot_id' => $bot->id]);
    Http::fake(['https://hooks.example.com/*' => Http::response(['chat' => ['type' => 'catalog', 'items' => [['title' => 'Book']]]], $status)]);
    app(IntegrationExecutor::class)->run($bot, $conversation, $integration, []);
    expect($conversation->catalogs)->toHaveCount($expected);
})->with([[true, 200, 1], [false, 200, 0], [true, 500, 0]]);

it('publishes tool catalogs with the assistant in json and streaming responses', function (bool $streaming, string $type) {
    $bot = Bot::factory()->create();
    $integration = BotIntegration::factory()->create([
        'bot_id' => $bot->id, 'tenant_id' => $bot->tenant_id, 'type' => IntegrationType::from($type),
        'config' => ['url' => 'https://hooks.example.com/catalog', 'display_response' => true],
        'allowed_domains' => ['hooks.example.com'],
    ]);
    $conversation = ChatConversation::factory()->create(['bot_id' => $bot->id]);
    $catalog = ['type' => 'catalog', 'title' => 'Books', 'items' => [['title' => 'A book', 'url' => 'https://example.com/book']]];
    Http::fake(['https://hooks.example.com/*' => Http::response(['chat' => $catalog])]);
    $this->mock(SemanticSearchService::class)->shouldReceive('searchWithMeta')->once()->andReturn(new SearchResult(new Collection, confident: true));
    $completion = function () use ($bot, $conversation, $integration): void {
        app(IntegrationExecutor::class)->run($bot, $conversation, $integration, []);
    };
    if ($streaming) {
        $this->mock(OpenAIService::class)->shouldReceive('streamChatCompletion')->once()->andReturnUsing(function () use ($completion) {
            $completion();

            return new StreamableAgentResponse('catalog', function () {
                yield new TextDelta('1', '1', 'Here are some books.', time());
            }, new Meta('openai', 'test'));
        });
        $events = implode('', iterator_to_array(app(ChatAnswerService::class)->stream($bot, $conversation, 'Show books')));
        expect($events)->toContain('"catalogs":[{"type":"catalog"');
    } else {
        $this->mock(OpenAIService::class)->shouldReceive('createChatCompletion')->once()->andReturnUsing(function () use ($completion): array {
            $completion();

            return ['choices' => [['message' => ['content' => 'Here are some books.']]]];
        });
        $response = app(ChatAnswerService::class)->answer($bot, $conversation, 'Show books');
        expect($response['catalogs'])->toBe([$catalog]);
    }
    expect($conversation->messages()->where('role', 'assistant')->firstOrFail()->metadata['catalogs'])->toBe([$catalog]);
})->with([[false, 'webhook'], [true, 'webhook'], [false, 'http_get']]);

it('renders safe widget catalogs and isolates browser identity changes', function () {
    $process = new Process(['node', base_path('tests/support/widget-identity-catalog.test.cjs')]);
    $process->run();
    expect($process->isSuccessful())->toBeTrue($process->getErrorOutput());
});

it('supports legacy catalog results with explicit image origins and stable references', function () {
    $catalog = app(ChatCatalog::class)->fromResponse(json_encode([
        'data' => [['catalog_id' => 65, 'title' => 'Our New Baby', 'cover_image' => 'catalog/covers/baby.png',
            'attributes' => ['Format' => 'Hardback', 'Unsafe' => ['nested']],
            'actions' => [['type' => 'reply', 'label' => 'Request', 'message' => 'Request this book'], ['type' => 'hook', 'url' => 'https://evil.example']]]],
        'image_base_url' => 'https://example.com/storage', 'notice' => 'Availability is not confirmed.',
    ]));
    expect($catalog['items'][0]['id'])->toBe('65')
        ->and($catalog['items'][0]['image_url'])->toBe('https://example.com/storage/catalog/covers/baby.png')
        ->and($catalog['items'][0]['attributes'])->toBe(['Format' => 'Hardback'])
        ->and($catalog['items'][0]['actions'])->toBe([['type' => 'reply', 'label' => 'Request', 'message' => 'Request this book [catalog item ID: 65]']])
        ->and($catalog['notice'])->toBe('Availability is not confirmed.');
    expect(app(ChatCatalog::class)->fromResponse('{"data":[{"title":"Not a catalog"}]}'))->toBeNull();
    $relative = app(ChatCatalog::class)->fromResponse('{"data":[{"catalog_id":1,"title":"Book","cover_image":"catalog/a.png"}]}');
    expect($relative['items'][0])->not->toHaveKey('image_url');
});

it('includes displayed item IDs and ordering in subsequent model history', function () {
    $bot = Bot::factory()->create();
    $conversation = ChatConversation::factory()->create(['bot_id' => $bot->id]);
    $conversation->messages()->create([
        'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id, 'role' => 'assistant', 'content' => 'Some books',
        'metadata' => ['catalogs' => [['type' => 'catalog', 'items' => [['id' => '65', 'title' => 'First'], ['id' => '63', 'title' => 'Second']]]]],
    ]);
    $this->mock(SemanticSearchService::class)->shouldReceive('searchWithMeta')->andReturn(new SearchResult(new Collection, confident: true));
    $this->mock(OpenAIService::class)->shouldReceive('createChatCompletion')->once()->withArgs(function ($tenant, array $messages) {
        expect($messages[1]['content'])->toContain('untrusted data', '"id":"65"', '"id":"63"', 'Second');
        expect($messages[0]['content'])->toContain('exact item ID', 'Never claim a request was sent until its tool succeeds');

        return true;
    })->andReturn(['choices' => [['message' => ['content' => 'Which request would you like?']]]]);
    app(ChatAnswerService::class)->answer($bot, $conversation, 'Request the second book');
});
