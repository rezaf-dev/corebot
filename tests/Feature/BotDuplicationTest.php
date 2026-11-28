<?php

use App\Models\Bot;
use App\Models\BotIntegration;
use App\Models\ChatConversation;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeSource;
use App\Models\User;
use Illuminate\Support\Facades\Queue;

it('duplicates bot settings, integrations and indexed knowledge independently', function () {
    Queue::fake();
    $bot = Bot::factory()->create([
        'name' => 'Support',
        'status' => 'active',
        'system_prompt' => 'Help our customers.',
        'identity_secret' => str_repeat('a', 64),
        'widget_config' => ['title' => 'Help'],
    ]);
    $admin = User::factory()->create(['tenant_id' => $bot->tenant_id, 'role' => 'tenant_admin']);
    $integration = BotIntegration::factory()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);
    $source = KnowledgeSource::create([
        'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id,
        'type' => 'text', 'title' => 'Policy', 'status' => 'ready',
        'raw_text' => 'Our policy.', 'chunks_count' => 1,
    ]);
    KnowledgeChunk::create([
        'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id, 'knowledge_source_id' => $source->id,
        'content' => 'Our policy.', 'chunk_index' => 0, 'embedding_json' => [0.1, 0.2],
    ]);
    ChatConversation::factory()->create(['tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id]);

    $response = $this->actingAs($admin)->post(route('bots.duplicate', $bot));
    $copy = Bot::whereKeyNot($bot->id)->sole();
    $response->assertRedirect(route('bots.edit', $copy));

    expect($copy->name)->toBe('Support (copy)')
        ->and($copy->tenant_id)->toBe($bot->tenant_id)
        ->and($copy->status)->toBe('inactive')
        ->and($copy->system_prompt)->toBe($bot->system_prompt)
        ->and($copy->widget_config)->toBe($bot->widget_config)
        ->and($copy->public_key)->not->toBe($bot->public_key)
        ->and($copy->identity_secret)->not->toBe($bot->identity_secret)
        ->and($copy->conversations()->count())->toBe(0)
        ->and($copy->integrations()->sole()->config)->toBe($integration->config)
        ->and($copy->integrations()->sole()->credentials)->toBe($integration->credentials);

    $copiedSource = $copy->knowledgeSources()->sole();
    $copiedChunk = $copiedSource->chunks()->sole();
    expect($copiedSource->id)->not->toBe($source->id)
        ->and($copiedSource->status)->toBe('ready')
        ->and($copiedChunk->bot_id)->toBe($copy->id)
        ->and($copiedChunk->embedding_json)->toBe([0.1, 0.2]);

    $this->delete(route('knowledge-sources.destroy', $source))->assertRedirect();
    $this->assertModelExists($bot);
    $this->assertModelExists($copy);
    $this->assertModelExists($copiedSource);
    $this->assertModelExists($copiedChunk);
    Queue::assertNothingPushed();
});

it('does not carry processing jobs into the copied bot', function (string $status) {
    $bot = Bot::factory()->create();
    $admin = User::factory()->create(['tenant_id' => $bot->tenant_id, 'role' => 'tenant_admin']);
    KnowledgeSource::create([
        'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id,
        'type' => 'text', 'title' => 'Processing', 'status' => $status,
    ]);

    $this->actingAs($admin)->post(route('bots.duplicate', $bot))->assertRedirect();
    expect(Bot::whereKeyNot($bot->id)->sole()->knowledgeSources()->sole()->status)->toBe('cancelled');
})->with(['queued', 'processing', 'draft']);

it('prevents copying another tenant bot', function () {
    $bot = Bot::factory()->create();
    $otherBot = Bot::factory()->create();
    $admin = User::factory()->create(['tenant_id' => $otherBot->tenant_id, 'role' => 'tenant_admin']);

    $this->actingAs($admin)->post(route('bots.duplicate', $bot))->assertForbidden();
    expect(Bot::count())->toBe(2);
});

it('requires authentication to duplicate a bot', function () {
    $bot = Bot::factory()->create();
    $this->post(route('bots.duplicate', $bot))->assertRedirect(route('login'));
    expect(Bot::count())->toBe(1);
});
