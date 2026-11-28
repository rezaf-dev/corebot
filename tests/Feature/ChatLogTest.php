<?php

use App\Enums\IntegrationType;
use App\Models\AiUsageLog;
use App\Models\Bot;
use App\Models\BotIntegration;
use App\Models\ChatConversation;
use App\Models\IntegrationActionLog;
use App\Models\RetrievalLog;
use App\Models\User;
use App\Services\Integrations\IntegrationExecutor;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

it('paginates logs and preserves filters while isolating workspaces', function () {
    $user = User::factory()->create();
    $bot = Bot::factory()->create(['tenant_id' => $user->tenant_id]);
    $integration = BotIntegration::factory()->webhook()->create(['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id]);
    foreach (range(1, 27) as $index) {
        IntegrationActionLog::create(['tenant_id' => $user->tenant_id, 'bot_id' => $integration->bot_id, 'bot_integration_id' => $integration->id, 'tool_name' => 'lookup', 'response_body' => 'order-123', 'response_status' => 200]);
    }
    $otherBot = Bot::factory()->create();
    $other = BotIntegration::factory()->webhook()->create(['tenant_id' => $otherBot->tenant_id, 'bot_id' => $otherBot->id]);
    IntegrationActionLog::create(['tenant_id' => $other->tenant_id, 'bot_id' => $other->bot_id, 'bot_integration_id' => $other->id, 'tool_name' => 'lookup', 'response_body' => 'order-123']);
    $this->actingAs($user)->get(route('logs.index', ['search' => 'order-123', 'outcome' => 'success', 'page' => 2]))
        ->assertSuccessful()->assertInertia(fn (Assert $page) => $page->component('Logs/Index')->where('logs.total', 27)->has('logs.data', 2)->where('logs.current_page', 2)->where('filters.search', 'order-123'));
    $this->get(route('logs.index', ['to' => today()->toDateString()]))->assertSuccessful();
    $this->get(route('logs.index', ['bot_id' => $other->bot_id]))->assertInertia(fn (Assert $page) => $page->where('logs.total', 0));
});

it('filters logs by outcome conversation bot and date and searches request data', function () {
    $user = User::factory()->create();
    $bot = Bot::factory()->create(['tenant_id' => $user->tenant_id]);
    $integration = BotIntegration::factory()->webhook()->create(['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id]);
    $conversation = ChatConversation::factory()->create(['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id]);
    $attributes = ['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id, 'bot_integration_id' => $integration->id, 'conversation_id' => $conversation->id, 'tool_name' => 'lookup', 'request_payload' => ['order' => 'unique-order']];
    $failed = IntegrationActionLog::create([...$attributes, 'error' => 'HTTP 422', 'response_status' => 422, 'completed_at' => now()]);
    IntegrationActionLog::create([...$attributes, 'response_status' => 200, 'completed_at' => now()]);
    IntegrationActionLog::create([...$attributes, 'error' => 'old'])->forceFill(['created_at' => now()->subDays(3)])->save();
    $this->actingAs($user)->get(route('logs.index', ['search' => 'unique-order', 'outcome' => 'error', 'bot_id' => $bot->id, 'conversation_id' => $conversation->id, 'from' => today()->toDateString(), 'to' => today()->toDateString()]))
        ->assertInertia(fn (Assert $page) => $page->where('logs.total', 1)->where('logs.data.0.id', $failed->id));
});

it('shows searchable knowledge and AI diagnostics', function () {
    $user = User::factory()->create();
    $bot = Bot::factory()->create(['tenant_id' => $user->tenant_id]);
    $conversation = ChatConversation::factory()->create(['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id]);
    RetrievalLog::create(['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id, 'conversation_id' => $conversation->id, 'selected_chunk_ids' => [], 'distances' => [], 'query' => 'shipping policy', 'context_text' => 'Ships tomorrow']);
    AiUsageLog::create(['tenant_id' => $user->tenant_id, 'bot_id' => $bot->id, 'type' => 'chat', 'model' => 'test-model', 'error_message' => 'rate limited']);
    $this->actingAs($user)->get(route('logs.index', ['type' => 'knowledge', 'search' => 'shipping']))->assertInertia(fn (Assert $page) => $page->where('logs.total', 1)->where('logs.data.0.context_text', 'Ships tomorrow'));
    $this->get(route('logs.index', ['type' => 'ai', 'search' => 'limited', 'outcome' => 'error']))->assertInertia(fn (Assert $page) => $page->where('logs.total', 1));
});

it('restricts diagnostics to active admins and validates filters', function () {
    $this->get(route('logs.index'))->assertRedirect(route('login'));
    $this->actingAs(User::factory()->create(['role' => 'agent']))->get(route('logs.index'))->assertForbidden();
    $this->actingAs(User::factory()->create())->getJson(route('logs.index', ['type' => 'invalid', 'from' => 'yesterday', 'page' => -1]))->assertUnprocessable()->assertJsonValidationErrors(['type', 'from', 'page']);
});

it('captures webhook requests failed results and elapsed time with nested secrets redacted', function () {
    Http::fake(['*' => Http::response(['message' => 'Invalid order', 'access_token' => 'response-secret'], 422)]);
    $bot = Bot::factory()->create();
    $integration = BotIntegration::factory()->webhook()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    $conversation = ChatConversation::factory()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    $result = app(IntegrationExecutor::class)->run($bot, $conversation, $integration, ['order' => ['id' => '123', 'api_key' => 'request-secret']]);
    $log = IntegrationActionLog::latest('id')->first();
    expect(json_decode($result, true)['success'])->toBeFalse()
        ->and($log->response_status)->toBe(422)
        ->and($log->response_body)->toContain('Invalid order')->not->toContain('response-secret')
        ->and($log->request_details['method'])->toBe('POST')
        ->and($log->request_details['payload']['arguments']['order']['api_key'])->toBe('[redacted]')
        ->and($log->request_payload['order']['api_key'])->toBe('[redacted]')
        ->and($log->duration_ms)->toBeInt()->toBeGreaterThanOrEqual(0)
        ->and($log->completed_at)->not->toBeNull();
});

it('records connection failures with completion and timing', function () {
    Http::fake(['*' => Http::failedConnection()]);
    $bot = Bot::factory()->create();
    $integration = BotIntegration::factory()->webhook()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    $conversation = ChatConversation::factory()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    app(IntegrationExecutor::class)->run($bot, $conversation, $integration, []);
    $log = IntegrationActionLog::latest('id')->first();
    expect($log->error)->not->toBeNull()->and($log->response_status)->toBeNull()->and($log->completed_at)->not->toBeNull()->and($log->duration_ms)->toBeInt();
});

it('records integration test calls without creating a conversation', function () {
    Http::fake(['*' => Http::response(['ok' => true], 200)]);
    $bot = Bot::factory()->create();
    $integration = BotIntegration::factory()->webhook()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    expect(app(IntegrationExecutor::class)->test($integration, $bot)['ok'])->toBeTrue();
    $log = IntegrationActionLog::latest('id')->first();
    expect($log->conversation_id)->toBeNull()->and($log->request_payload)->toBe(['test' => true])->and($log->response_status)->toBe(200)->and($log->completed_at)->not->toBeNull();
    expect($bot->conversations()->count())->toBe(0);
});

it('captures failed HTTP GET results and redacts query credentials', function () {
    Http::fake(['*' => Http::response('Unavailable', 503)]);
    $bot = Bot::factory()->create();
    $integration = BotIntegration::factory()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id, 'type' => IntegrationType::HttpGet, 'config' => ['url' => 'https://hooks.example.com/search?token=hidden'], 'allowed_domains' => ['hooks.example.com']]);
    $conversation = ChatConversation::factory()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    app(IntegrationExecutor::class)->run($bot, $conversation, $integration, ['query' => ['api_key' => 'hidden-key', 'term' => 'item']]);
    $log = IntegrationActionLog::latest('id')->first();
    expect($log->response_status)->toBe(503)->and($log->response_body)->toBe('Unavailable')->and($log->request_details['method'])->toBe('GET')->and($log->request_details['url'])->not->toContain('hidden')->and($log->request_details['query']['api_key'])->toBe('[redacted]');
});
