<?php

use App\Models\Bot;
use App\Models\BotIntegration;
use App\Models\ChatConversation;
use App\Models\User;
use App\Services\Integrations\IntegrationExecutor;
use App\Support\WidgetIdentity;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

function widgetIdentityToken(Bot $bot, array $claims = [], ?string $secret = null, string $algorithm = 'HS256'): string
{
    $encode = fn (string $value): string => rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    $head = $encode(json_encode(['alg' => $algorithm, 'typ' => 'JWT']));
    $body = $encode(json_encode(array_replace([
        'sub' => 'customer-123', 'aud' => $bot->public_key, 'iat' => now()->timestamp,
        'exp' => now()->addMinutes(5)->timestamp, 'name' => 'Alex', 'email' => 'alex@example.com',
    ], $claims)));

    return $head.'.'.$body.'.'.$encode(hash_hmac('sha256', $head.'.'.$body, $secret ?? $bot->identity_secret, true));
}

beforeEach(function () {
    $this->identityBot = Bot::factory()->create(['identity_secret' => str_repeat('s', 64)]);
});

it('binds signed host identity separately from browser contact and never exposes the secret', function () {
    $bot = $this->identityBot;
    $start = $this->postJson('/api/public/chat/start', [
        'bot_public_key' => $bot->public_key, 'identity_token' => widgetIdentityToken($bot),
        'visitor_id' => 'untrusted-id', 'verified_identity' => ['sub' => 'attacker'],
    ])->assertSuccessful();
    $conversation = ChatConversation::findOrFail($start->json('conversation_id'));
    expect($conversation->verified_identity['sub'])->toBe('customer-123')
        ->and($conversation->visitor_name)->toBe('Alex')
        ->and($bot->toArray())->not->toHaveKey('identity_secret')
        ->and($bot->getRawOriginal('identity_secret'))->not->toBe($bot->identity_secret);
    $this->getJson('/api/public/chat/widget-config?bot_public_key='.$bot->public_key)->assertDontSee($bot->identity_secret);
});

it('rejects invalid identity assertions', function (array $claims, ?string $secret, string $algorithm) {
    $this->postJson('/api/public/chat/start', [
        'bot_public_key' => $this->identityBot->public_key,
        'identity_token' => widgetIdentityToken($this->identityBot, $claims, $secret, $algorithm),
    ])->assertUnprocessable()->assertJsonValidationErrors('identity_token');
    expect(ChatConversation::count())->toBe(0);
})->with([
    'forged signature' => [[], 'wrong-secret', 'HS256'],
    'wrong audience' => [['aud' => 'other-bot'], null, 'HS256'],
    'expired' => [['iat' => 1, 'exp' => 2], null, 'HS256'],
    'future issuance' => [['iat' => 9999999999, 'exp' => 10000000000], null, 'HS256'],
    'excessive lifetime' => [['iat' => 1, 'exp' => 9999999999], null, 'HS256'],
    'no subject' => [['sub' => ''], null, 'HS256'],
    'numeric subject' => [['sub' => 123], null, 'HS256'],
    'wrong algorithm' => [[], null, 'none'],
    'string expiry' => [['exp' => '9999999999'], null, 'HS256'],
]);

it('requires matching current identity for every conversation endpoint', function (string $path, array $extra) {
    $bot = $this->identityBot;
    $conversation = ChatConversation::factory()->create([
        'bot_id' => $bot->id, 'public_session_token' => hash('sha256', str_repeat('x', 64)),
        'verified_identity' => ['sub' => 'customer-123', 'exp' => now()->addMinute()->timestamp],
    ]);
    $payload = ['bot_public_key' => $bot->public_key, 'conversation_id' => $conversation->id, 'conversation_token' => str_repeat('x', 64), ...$extra];
    $this->postJson('/api/public/chat/'.$path, $payload)->assertForbidden();
    $this->postJson('/api/public/chat/'.$path, [...$payload, 'identity_token' => widgetIdentityToken($bot, ['sub' => 'another-user'])])->assertForbidden();
    $this->postJson('/api/public/chat/'.$path, [...$payload, 'identity_token' => widgetIdentityToken($bot, ['iat' => 1, 'exp' => 2])])->assertUnprocessable();
})->with([
    ['message', ['message' => 'Hello']], ['message/stream', ['message' => 'Hello']],
    ['contact', ['visitor_name' => 'Fake']], ['manual-messages', []],
    ['feedback', ['chat_message_id' => 123, 'vote' => 'up']],
]);

it('refreshes a matching identity but never restores verified contact via unsigned visitor id', function () {
    $bot = $this->identityBot;
    $conversation = ChatConversation::factory()->create([
        'bot_id' => $bot->id, 'visitor_id' => 'shared-browser', 'visitor_email' => 'private@example.com',
        'public_session_token' => hash('sha256', str_repeat('x', 64)),
        'verified_identity' => ['sub' => 'customer-123', 'exp' => 1],
    ]);
    $this->postJson('/api/public/chat/manual-messages', [
        'bot_public_key' => $bot->public_key, 'conversation_id' => $conversation->id,
        'conversation_token' => str_repeat('x', 64), 'identity_token' => widgetIdentityToken($bot),
    ])->assertSuccessful();
    expect($conversation->fresh()->verified_identity['exp'])->toBeGreaterThan(now()->timestamp);
    $start = $this->postJson('/api/public/chat/start', ['bot_public_key' => $bot->public_key, 'visitor_id' => 'shared-browser'])->assertSuccessful();
    expect(ChatConversation::find($start->json('conversation_id'))->visitor_email)->toBeNull();
});

it('blocks protected webhooks without fresh identity and delivers verified identity with service credentials', function () {
    Http::fake(['https://hooks.example.com/*' => Http::response(['ok' => true])]);
    $bot = $this->identityBot;
    $integration = BotIntegration::factory()->webhook()->create([
        'bot_id' => $bot->id, 'tenant_id' => $bot->tenant_id,
        'config' => ['url' => 'https://hooks.example.com/action', 'requires_identity' => true],
        'credentials' => ['bearer_token' => 'server-only-secret'],
    ]);
    $conversation = ChatConversation::factory()->create(['bot_id' => $bot->id]);
    $executor = app(IntegrationExecutor::class);
    expect(json_decode($executor->run($bot, $conversation, $integration, []), true)['success'])->toBeFalse();
    Http::assertNothingSent();
    $conversation->update(['verified_identity' => ['sub' => 'customer-123', 'exp' => now()->addMinutes(5)->timestamp]]);
    expect(json_decode($executor->run($bot, $conversation, $integration, ['identity' => ['user_id' => 'attacker']]), true)['success'])->toBeTrue();
    Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer server-only-secret') && $request['identity']['user_id'] === 'customer-123');
});

it('lets only the owning admin save the secret and invalidates old tokens on rotation', function () {
    $bot = $this->identityBot;
    $oldToken = widgetIdentityToken($bot);
    $admin = User::factory()->create(['tenant_id' => $bot->tenant_id, 'role' => 'tenant_admin']);
    $agent = User::factory()->create(['tenant_id' => $bot->tenant_id, 'role' => 'agent']);
    $other = User::factory()->create(['role' => 'tenant_admin']);
    $this->actingAs($agent)->put(route('bots.integrations.identity.update', $bot), ['identity_secret' => str_repeat('n', 64)])->assertForbidden();
    $this->actingAs($other)->put(route('bots.integrations.identity.update', $bot), ['identity_secret' => str_repeat('n', 64)])->assertForbidden();
    $this->actingAs($admin)->put(route('bots.integrations.identity.update', $bot), ['identity_secret' => 'short'])->assertSessionHasErrors('identity_secret')->assertSessionMissing('_old_input.identity_secret');
    $this->actingAs($admin)->put(route('bots.integrations.identity.update', $bot), ['identity_secret' => str_repeat('n', 64)])->assertRedirect()->assertSessionHasNoErrors();
    expect($bot->fresh()->identity_secret)->toBe(str_repeat('n', 64));
    expect(fn () => app(WidgetIdentity::class)->verify($bot->fresh(), $oldToken))->toThrow(ValidationException::class);
});

it('shows verified user details to the support team and preserves catalogs in message history', function () {
    $bot = $this->identityBot;
    $admin = User::factory()->create(['tenant_id' => $bot->tenant_id, 'role' => 'tenant_admin']);
    $conversation = ChatConversation::factory()->create([
        'bot_id' => $bot->id, 'verified_identity' => ['sub' => 'customer-123', 'exp' => now()->addMinute()->timestamp],
    ]);
    $catalog = ['type' => 'catalog', 'items' => [['title' => 'Book']]];
    $message = $conversation->messages()->create([
        'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id, 'role' => 'assistant', 'content' => 'Books',
        'metadata' => ['catalogs' => [$catalog]],
    ]);
    $this->actingAs($admin)->get(route('conversations.show', $conversation))->assertSuccessful()
        ->assertInertia(fn ($page) => $page->where('conversation.verified_identity.sub', 'customer-123')
            ->where('conversation.messages.0.metadata.catalogs.0.items.0.title', 'Book'));
    $this->getJson(route('conversations.messages.index', ['conversation' => $conversation, 'before_id' => $message->id + 1]))
        ->assertSuccessful()->assertJsonPath('messages.0.metadata.catalogs.0.items.0.title', 'Book');
});
