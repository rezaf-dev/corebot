<?php

use App\Models\Bot;
use App\Models\KnowledgeChunk;
use App\Models\KnowledgeSource;
use App\Models\Tenant;
use App\Services\AI\OpenAIService;
use App\Services\Rag\SemanticSearchService;
use Illuminate\Support\Facades\Cache;

it('excludes chunks outside the similarity threshold', function () {
    $tenant = Tenant::query()->create([
        'name' => 'OMC',
        'slug' => 'omc',
        'status' => 'active',
    ]);

    $bot = Bot::query()->create([
        'tenant_id' => $tenant->id,
        'name' => 'Support',
        'status' => 'active',
        'max_context_chunks' => 3,
        'similarity_threshold' => 0.001,
    ]);

    $source = KnowledgeSource::query()->create([
        'tenant_id' => $tenant->id,
        'bot_id' => $bot->id,
        'type' => 'text',
        'title' => 'Patient handling',
        'status' => 'ready',
        'raw_text' => 'Duplicate patients are merged by administrators after reviewing identifiers.',
        'chunks_count' => 1,
    ]);

    $embedding = array_fill(0, 1536, 0.0);
    $embedding[1] = 1.0;

    KnowledgeChunk::query()->create([
        'tenant_id' => $tenant->id,
        'bot_id' => $bot->id,
        'knowledge_source_id' => $source->id,
        'content' => 'Duplicate patients are merged by administrators after reviewing identifiers.',
        'embedding_json' => $embedding,
        'token_count' => 9,
        'chunk_index' => 0,
        'metadata' => ['source_title' => 'Patient handling'],
    ]);

    $queryEmbedding = array_fill(0, 1536, 0.0);
    $queryEmbedding[0] = 1.0;

    $this->mock(OpenAIService::class)
        ->shouldReceive('createEmbedding')
        ->once()
        ->andReturn($queryEmbedding);

    $chunks = app(SemanticSearchService::class)->search($bot, 'How are duplicate patients handled?');

    expect($chunks)->toBeEmpty();
});

it('reuses cached query embeddings', function () {
    Cache::flush();

    $tenant = Tenant::query()->create([
        'name' => 'Cache Demo',
        'slug' => 'cache-demo',
        'status' => 'active',
    ]);
    $bot = Bot::query()->create([
        'tenant_id' => $tenant->id,
        'name' => 'Support',
        'status' => 'active',
    ]);
    $queryEmbedding = array_fill(0, 1536, 0.0);
    $queryEmbedding[0] = 1.0;

    $this->mock(OpenAIService::class)
        ->shouldReceive('createEmbedding')
        ->once()
        ->andReturn($queryEmbedding);

    $search = app(SemanticSearchService::class);
    $search->search($bot, 'How do I reset my password?');
    $search->search($bot, '  HOW DO I RESET MY PASSWORD? ');
});

it('deduplicates relevant excerpts and bounds their UTF-8 content', function () {
    config(['rag.context_max_bytes' => 90, 'rag.chunk_max_bytes' => 60]);
    $bot = Bot::factory()->create(['max_context_chunks' => 6]);
    $source = KnowledgeSource::create(['bot_id' => $bot->id, 'tenant_id' => $bot->tenant_id, 'type' => 'text', 'title' => 'Guide', 'status' => 'ready']);
    foreach ([str_repeat('سلام', 30), str_repeat('سلام', 30), str_repeat('Useful content ', 20)] as $index => $content) {
        KnowledgeChunk::create([
            'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id, 'knowledge_source_id' => $source->id,
            'content' => $content, 'embedding_json' => [1, 0], 'token_count' => 100, 'chunk_index' => $index,
            'metadata' => ['source_title' => 'Guide', 'source_url' => 'https://example.com/guide'],
        ]);
    }
    $this->mock(OpenAIService::class)->shouldReceive('createEmbedding')->once()->andReturn([1, 0]);
    $result = app(SemanticSearchService::class)->searchWithMeta($bot, 'Unique query for bounded context');
    expect($result->confident)->toBeTrue()->and($result->chunks)->toHaveCount(2)
        ->and($result->chunks->sum(fn ($chunk) => strlen($chunk->content)))->toBeLessThanOrEqual(90);
    foreach ($result->chunks as $chunk) {
        expect(strlen($chunk->content))->toBeLessThanOrEqual(60)
            ->and(mb_check_encoding($chunk->content, 'UTF-8'))->toBeTrue()
            ->and($chunk->metadata['source_url'])->toBe('https://example.com/guide');
    }
    expect(KnowledgeChunk::where('knowledge_source_id', $source->id)->first()->content)->toBe(str_repeat('سلام', 30));
});
