<?php

use App\Models\Bot;
use App\Models\ChatConversation;
use App\Models\Tenant;
use App\Models\User;

it('falls back to the inbox for unavailable saved destinations', function (string $role, string $destination) {
    $user = User::factory()->create(['tenant_id' => Tenant::factory(), 'role' => $role]);
    $foreign = ChatConversation::factory()->create();
    $deleted = ChatConversation::factory()->create();
    $deleted->delete();
    $foreignBot = Bot::factory()->create();
    $intended = match ($destination) {
        'foreign conversation' => route('conversations.show', $foreign),
        'deleted conversation' => route('conversations.show', $deleted),
        'foreign bot' => route('bots.edit', $foreignBot),
        'settings' => route('bots.index'),
        'platform' => route('admin.index'),
        'external' => 'https://other.test/conversations',
        default => url($destination),
    };

    $this->withSession(['url.intended' => $intended])->post(route('login'), [
        'email' => $user->email, 'password' => 'password',
    ])->assertRedirect(route('conversations.index', absolute: false))->assertSessionMissing('url.intended');
})->with([
    ['agent', 'foreign conversation'],
    ['tenant_admin', 'foreign conversation'],
    ['super_admin', 'deleted conversation'],
    ['tenant_admin', 'deleted conversation'],
    ['tenant_admin', 'foreign bot'],
    ['agent', 'settings'],
    ['tenant_admin', 'platform'],
    ['tenant_admin', 'external'],
    ['tenant_admin', '/does-not-exist'],
    ['tenant_admin', '/conversations/not-an-id'],
    ['tenant_admin', '/bots/not-an-id/edit'],
    ['agent', '/profile/deleted'],
]);

it('preserves accessible saved destinations for the account', function (string $role, string $destination) {
    $tenant = Tenant::factory()->create();
    $user = User::factory()->create(['tenant_id' => $tenant->id, 'role' => $role]);
    $bot = Bot::factory()->create(['tenant_id' => $tenant->id]);
    $conversation = ChatConversation::factory()->create(['bot_id' => $bot->id]);
    $intended = match ($destination) {
        'conversation' => route('conversations.show', $conversation),
        'bot' => route('bots.edit', $bot),
        default => route($destination),
    };

    $this->withSession(['url.intended' => $intended])->post(route('login'), [
        'email' => $user->email, 'password' => 'password',
    ])->assertRedirect($intended)->assertSessionMissing('url.intended');

    $this->get($intended)->assertSuccessful();
})->with([
    ['agent', 'conversation'],
    ['tenant_admin', 'conversation'],
    ['super_admin', 'conversation'],
    ['tenant_admin', 'bot'],
    ['tenant_admin', 'settings.index'],
    ['agent', 'profile.edit'],
    ['super_admin', 'admin.index'],
]);

it('clears the previous account destination when logging out and switching accounts', function () {
    $first = User::factory()->create();
    $second = User::factory()->create();
    $conversation = ChatConversation::factory()->create();

    $this->actingAs($first)->withSession(['url.intended' => route('conversations.show', $conversation)])
        ->post(route('logout'))->assertSessionMissing('url.intended');

    $this->post(route('login'), ['email' => $second->email, 'password' => 'password'])
        ->assertRedirect(route('conversations.index', absolute: false));
});
