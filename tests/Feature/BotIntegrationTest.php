<?php

use App\Models\Bot;
use App\Models\BotIntegration;
use App\Models\Tenant;
use App\Models\User;

it('allows tenant admin to create bot integrations', function () {
    $tenant = Tenant::create(['name' => 'Demo', 'slug' => 'demo-bot-int', 'status' => 'active']);
    $user = User::factory()->create(['tenant_id' => $tenant->id, 'role' => 'tenant_admin']);
    $bot = Bot::create(['tenant_id' => $tenant->id, 'name' => 'Support']);

    $this->actingAs($user)
        ->from(route('bots.edit', $bot))
        ->post(route('bots.integrations.store', $bot), [
            'type' => 'create_lead',
            'name' => 'Capture lead',
            'description' => 'Save visitor contact details.',
            'enabled' => true,
        ])
        ->assertRedirect(route('bots.edit', $bot));

    $integration = BotIntegration::query()->where('bot_id', $bot->id)->first();

    expect($integration)->not->toBeNull()
        ->and($integration->name)->toBe('Capture lead')
        ->and($integration->type->value)->toBe('create_lead');
});

it('encrypts integration credentials', function () {
    $tenant = Tenant::create(['name' => 'Demo', 'slug' => 'demo-bot-int-enc', 'status' => 'active']);
    $user = User::factory()->create(['tenant_id' => $tenant->id, 'role' => 'tenant_admin']);
    $bot = Bot::create(['tenant_id' => $tenant->id, 'name' => 'Support']);

    $this->actingAs($user)
        ->post(route('bots.integrations.store', $bot), [
            'type' => 'http_get',
            'name' => 'CRM lookup',
            'description' => 'Query CRM API.',
            'enabled' => true,
            'config' => ['url' => 'https://api.example.com/status'],
            'allowed_domains' => 'api.example.com',
            'credentials' => ['bearer_token' => 'secret-token'],
        ])
        ->assertRedirect();

    $integration = BotIntegration::query()->firstOrFail();

    expect($integration->resolvedCredentials()['bearer_token'])->toBe('secret-token')
        ->and($integration->getAttributes()['credentials'])->not->toContain('secret-token');
});

it('forbids integration management for other tenants', function () {
    $tenantA = Tenant::create(['name' => 'A', 'slug' => 'tenant-a-int', 'status' => 'active']);
    $tenantB = Tenant::create(['name' => 'B', 'slug' => 'tenant-b-int', 'status' => 'active']);
    $userB = User::factory()->create(['tenant_id' => $tenantB->id, 'role' => 'tenant_admin']);
    $botA = Bot::create(['tenant_id' => $tenantA->id, 'name' => 'A bot']);

    $this->actingAs($userB)
        ->post(route('bots.integrations.store', $botA), [
            'type' => 'create_lead',
            'name' => 'Lead',
            'enabled' => true,
        ])
        ->assertForbidden();
});

it('saves authenticated webhook and catalog response options', function () {
    $bot = Bot::factory()->create();
    $admin = User::factory()->create(['tenant_id' => $bot->tenant_id, 'role' => 'tenant_admin']);
    $this->actingAs($admin)->post(route('bots.integrations.store', $bot), [
        'type' => 'webhook', 'name' => 'My book catalog', 'enabled' => true,
        'config' => ['url' => 'https://api.example.com/catalog', 'requires_identity' => true, 'display_response' => true],
        'credentials' => ['bearer_token' => 'service-secret'],
    ])->assertRedirect()->assertSessionHasNoErrors();
    $integration = $bot->integrations()->firstOrFail();
    expect($integration->resolvedConfig()['requires_identity'])->toBeTrue()
        ->and($integration->resolvedConfig()['display_response'])->toBeTrue();
    $this->put(route('bots.integrations.update', [$bot, $integration]), [
        'type' => 'webhook', 'name' => 'Updated catalog',
        'config' => ['url' => 'https://api.example.com/catalog', 'requires_identity' => true, 'display_response' => true],
        'credentials' => ['bearer_token' => ''],
    ])->assertRedirect()->assertSessionHasNoErrors();
    expect($integration->fresh()->resolvedCredentials()['bearer_token'])->toBe('service-secret');
});
