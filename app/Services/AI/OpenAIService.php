<?php

namespace App\Services\AI;

use App\Ai\Agents\TenantChatAgent;
use App\Models\AiUsageLog;
use App\Models\Tenant;
use App\Models\TenantAiSetting;
use Laravel\Ai\Ai;
use Laravel\Ai\Embeddings;
use Laravel\Ai\Messages\Message;
use Laravel\Ai\Responses\AgentResponse;
use Laravel\Ai\Responses\StreamableAgentResponse;
use RuntimeException;
use Throwable;

use function Illuminate\Support\defer;

class OpenAIService
{
    public function createEmbedding(Tenant $tenant, string $text, array $context = []): array
    {
        $settings = $this->usableSettings($tenant);
        $provider = $this->configureProvider($settings);

        try {
            $response = Embeddings::for([$text])
                ->timeout(45)
                ->generate($provider, $settings->embedding_model);

            $usage = [
                'prompt_tokens' => $response->tokens,
                'total_tokens' => $response->tokens,
            ];

            if ($context['defer_usage_log'] ?? false) {
                defer(fn () => $this->logUsage(
                    $tenant,
                    'embedding',
                    $response->meta->model ?? $settings->embedding_model,
                    $usage,
                    $context,
                ));
            } else {
                $this->logUsage(
                    $tenant,
                    'embedding',
                    $response->meta->model ?? $settings->embedding_model,
                    $usage,
                    $context,
                );
            }

            return $response->first();
        } catch (Throwable $e) {
            $this->logUsage($tenant, 'embedding', $settings->embedding_model, [], $context, $e->getMessage());
            throw new RuntimeException('Embedding generation failed.');
        }
    }

    public function createChatCompletion(Tenant $tenant, array $messages, array $options = []): array
    {
        $settings = $this->usableSettings($tenant);
        $model = $options['model'] ?? $settings->chat_model;
        $provider = $this->configureProvider($settings);

        try {
            $response = $this->prompt($messages, $options)
                ->prompt(
                    $this->currentPrompt($messages),
                    provider: $provider,
                    model: $model,
                    timeout: 60,
                );

            $this->logAgentUsage($tenant, 'chat', $response, $options);

            return [
                'choices' => [
                    [
                        'message' => [
                            'role' => 'assistant',
                            'content' => $response->text,
                        ],
                    ],
                ],
                'usage' => $response->usage->toArray(),
            ];
        } catch (Throwable $e) {
            $this->logUsage($tenant, 'chat', $model, [], $options, $e->getMessage());
            throw new RuntimeException('Chat completion failed.');
        }
    }

    public function streamChatCompletion(Tenant $tenant, array $messages, array $options = []): StreamableAgentResponse
    {
        $settings = $this->usableSettings($tenant);
        $model = $options['model'] ?? $settings->chat_model;
        $provider = $this->configureProvider($settings);

        try {
            return $this->prompt($messages, $options)
                ->stream(
                    $this->currentPrompt($messages),
                    provider: $provider,
                    model: $model,
                    timeout: 60,
                )
                ->then(function ($response) use ($tenant, $options): void {
                    defer(fn () => $this->logAgentUsage($tenant, 'chat', $response, $options));
                });
        } catch (Throwable $e) {
            $this->logUsage($tenant, 'chat', $model, [], $options, $e->getMessage());
            throw new RuntimeException('Chat completion failed.');
        }
    }

    public function testApiKey(Tenant $tenant): bool
    {
        $settings = $tenant->aiSetting;

        if (! $settings || ! $settings->api_key) {
            throw new RuntimeException('API key is missing.');
        }

        $provider = $this->configureProvider($settings);

        Embeddings::for(['connection test'])
            ->timeout(20)
            ->generate($provider, $settings->embedding_model);

        $this->prompt([], [])
            ->prompt(
                'Reply with OK.',
                provider: $provider,
                model: $settings->chat_model,
                timeout: 20,
            );

        return true;
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function prompt(array $messages, array $options): TenantChatAgent
    {
        return new TenantChatAgent(
            instructions: $this->instructions($messages),
            messages: $this->contextMessages($messages),
            tools: $options['tools'] ?? [],
            temperature: (float) ($options['temperature'] ?? 0.2),
        );
    }

    private function instructions(array $messages): string
    {
        return collect($messages)
            ->where('role', 'system')
            ->pluck('content')
            ->filter()
            ->implode("\n\n");
    }

    private function currentPrompt(array $messages): string
    {
        return collect($messages)
            ->where('role', 'user')
            ->last()['content'] ?? '';
    }

    /**
     * @return Message[]
     */
    private function contextMessages(array $messages): array
    {
        $currentUserIndex = collect($messages)->keys()->reverse()->first(
            fn ($index) => ($messages[$index]['role'] ?? null) === 'user'
        );

        return collect($messages)
            ->reject(fn (array $message, int $index) => ($message['role'] ?? null) === 'system' || $index === $currentUserIndex)
            ->map(fn (array $message) => new Message($message['role'], $message['content']))
            ->values()
            ->all();
    }

    private function usableSettings(Tenant $tenant): TenantAiSetting
    {
        $settings = $tenant->aiSetting;

        if (! $settings || ! $settings->canUseAi()) {
            throw new RuntimeException('Tenant AI settings are not active.');
        }

        return $settings;
    }

    private function configureProvider(TenantAiSetting $settings): string
    {
        $provider = $settings->provider;

        config([
            "ai.providers.{$provider}.key" => $settings->api_key,
            "ai.providers.{$provider}.url" => rtrim($settings->base_url, '/'),
            "ai.providers.{$provider}.models.text.default" => $settings->chat_model,
            "ai.providers.{$provider}.models.embeddings.default" => $settings->embedding_model,
            "ai.providers.{$provider}.models.embeddings.dimensions" => $settings->embedding_dimensions,
        ]);

        if ($provider === 'openrouter') {
            config([
                'ai.providers.openrouter.http_referer' => config('app.url'),
                'ai.providers.openrouter.x_title' => config('app.name'),
            ]);
        }

        Ai::forgetInstance($provider);

        return $provider;
    }

    private function logAgentUsage(Tenant $tenant, string $type, AgentResponse $response, array $context = []): void
    {
        $usage = $response->usage->toArray();
        $usage['total_tokens'] = ($usage['prompt_tokens'] ?? 0) + ($usage['completion_tokens'] ?? 0);

        $this->logUsage($tenant, $type, $response->meta->model ?? $context['model'] ?? 'unknown', $usage, $context);
    }

    private function logUsage(Tenant $tenant, string $type, string $model, array $usage, array $context = [], ?string $error = null): void
    {
        AiUsageLog::create([
            'tenant_id' => $tenant->id,
            'bot_id' => $context['bot_id'] ?? null,
            'conversation_id' => $context['conversation_id'] ?? null,
            'knowledge_source_id' => $context['knowledge_source_id'] ?? null,
            'type' => $type,
            'purpose' => $context['purpose'] ?? ($type === 'embedding' ? (isset($context['knowledge_source_id']) ? 'knowledge_indexing' : 'knowledge_search') : 'chat_answer'),
            'provider' => $tenant->aiSetting?->provider ?? 'openai',
            'model' => $model,
            'input_tokens' => $usage['prompt_tokens'] ?? null,
            'output_tokens' => $usage['completion_tokens'] ?? null,
            'total_tokens' => $usage['total_tokens'] ?? null,
            'error_message' => $error ? str($error)->limit(500)->toString() : null,
        ]);
    }
}
