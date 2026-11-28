<?php

use App\Ai\Tools\RetrieveChatHistory;
use App\Models\Bot;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Services\AI\OpenAIService;
use App\Services\Conversations\VisitorHistory;
use App\Services\Rag\ChatAnswerService;
use App\Services\Rag\SearchResult;
use App\Services\Rag\SemanticSearchService;
use Laravel\Ai\Responses\Data\Meta;
use Laravel\Ai\Responses\StreamableAgentResponse;
use Laravel\Ai\Streaming\Events\TextDelta;
use Laravel\Ai\Tools\Request;

function historyConversation(Bot $bot, ?string $subject = 'visitor-a'): ChatConversation
{
    return ChatConversation::factory()->create([
        'tenant_id' => $bot->tenant_id, 'bot_id' => $bot->id,
        'verified_identity' => $subject === null ? null : ['sub' => $subject, 'exp' => now()->addMinutes(10)->timestamp],
    ]);
}

function historyMessage(ChatConversation $conversation, string $text, string $role = 'user', ?string $age = null): ChatMessage
{
    $message = $conversation->messages()->create([
        'tenant_id' => $conversation->tenant_id, 'bot_id' => $conversation->bot_id,
        'role' => $role, 'content' => $text,
    ]);
    if ($age !== null) {
        $message->created_at = now()->sub($age);
        $message->save();
    }

    return $message;
}

it('limits cross-chat memory and history to the same verified visitor, bot and workspace', function () {
    $bot = Bot::factory()->create(['identity_secret' => str_repeat('s', 64)]);
    $previous = historyConversation($bot);
    $current = historyConversation($bot);
    historyMessage($previous, 'Earlier billing question');
    historyMessage($previous, 'Outdated billing question', age: '31 days');
    historyMessage(historyConversation($bot, 'someone-else'), 'Private billing question');
    $otherBot = Bot::factory()->create(['tenant_id' => $bot->tenant_id, 'identity_secret' => str_repeat('s', 64)]);
    historyMessage(historyConversation($otherBot), 'Other bot billing question');
    historyMessage(historyConversation(Bot::factory()->create()), 'Other workspace billing question');

    $history = app(VisitorHistory::class);
    expect($history->memory($bot, $current))->toContain('Earlier billing question', 'untrusted excerpts')
        ->not->toContain('Outdated', 'Private', 'Other bot', 'Other workspace');
    $tool = new RetrieveChatHistory($bot, $current, $history);
    $result = json_decode($tool->handle(new Request(['query' => 'billing'])), true);
    expect(array_column($result['messages'], 'content'))->toBe(['Earlier billing question']);
    expect($history->retrieve($otherBot, $current, ''))->toBeEmpty();
});

it('does not trust anonymous visitor ids or expired identity for previous chats', function (bool $expired) {
    $bot = Bot::factory()->create(['identity_secret' => str_repeat('s', 64)]);
    $previous = historyConversation($bot);
    $current = historyConversation($bot, $expired ? 'visitor-a' : null);
    $current->update([
        'visitor_id' => $previous->visitor_id,
        'verified_identity' => $expired ? ['sub' => 'visitor-a', 'exp' => now()->subMinute()->timestamp] : null,
    ]);
    historyMessage($previous, 'Private previous message');
    historyMessage($current, 'Current message');
    $history = app(VisitorHistory::class);
    expect($history->memory($bot, $current))->toBe('')
        ->and(array_column($history->retrieve($bot, $current, ''), 'content'))->toBe(['Current message']);
})->with([false, true]);

it('bounds memory excerpts and history results and honors search', function () {
    $bot = Bot::factory()->create(['identity_secret' => str_repeat('s', 64)]);
    $previous = historyConversation($bot);
    $current = historyConversation($bot);
    foreach (range(1, 15) as $index) {
        historyMessage($previous, "Topic {$index} ".str_repeat('x', 1500));
    }
    $history = app(VisitorHistory::class);
    expect(strlen($history->memory($bot, $current)))->toBeLessThan(1100)
        ->and($history->retrieve($bot, $current, ''))->toHaveCount(10)
        ->and($history->retrieve($bot, $current, 'Topic 12')[0]['content'])->toStartWith('Topic 12')
        ->and(strlen($history->retrieve($bot, $current, 'Topic 12')[0]['content']))->toBeLessThanOrEqual(1003);
    $previous->delete();
    expect($history->retrieve($bot, $current, ''))->toBeEmpty();
});

it('does not retrieve history during human support', function () {
    $bot = Bot::factory()->create();
    $current = historyConversation($bot, null);
    $current->update(['support_mode' => 'human']);
    $tool = new RetrieveChatHistory($bot, $current, app(VisitorHistory::class));
    expect($tool->handle(new Request(['query' => ''])))->toBe('History is unavailable for this conversation.');
});

it('sends recent current-chat context and brief memory instead of old transcripts', function (bool $streaming) {
    $bot = Bot::factory()->create(['system_prompt' => 'You help customers.', 'identity_secret' => str_repeat('s', 64)]);
    $previous = historyConversation($bot);
    $current = historyConversation($bot);
    historyMessage($previous, 'Previous visitor topic');
    historyMessage($previous, 'Previous assistant transcript', 'assistant');
    historyMessage($current, 'Old current-chat message', age: '31 minutes');
    historyMessage($current, 'Recent current-chat message');
    $this->mock(SemanticSearchService::class)->shouldReceive('searchWithMeta')->once()
        ->andReturn(new SearchResult(collect(), confident: false));
    $completion = $this->mock(OpenAIService::class)->shouldReceive($streaming ? 'streamChatCompletion' : 'createChatCompletion')->once()
        ->withArgs(function ($tenant, array $messages, array $options): bool {
            expect($messages[0]['content'])->toContain('Previous visitor topic', 'even if the bot owner did not request buttons', 'retrieve_chat_history');
            expect(array_column($messages, 'content'))->not->toContain('Previous assistant transcript', 'Old current-chat message', 'Previous visitor topic');
            expect($messages[1]['content'])->toBe('Recent current-chat message')
                ->and($messages[2]['content'])->toBe('Continue please')
                ->and(collect($options['tools'])->map->name()->all())->toContain('retrieve_chat_history');

            return true;
        });
    if ($streaming) {
        $completion->andReturn(new StreamableAgentResponse('history', function () {
            yield new TextDelta('1', '1', 'How can we help?', time());
        }, new Meta('openai', 'test')));
        iterator_to_array(app(ChatAnswerService::class)->stream($bot->load('tenant'), $current, 'Continue please'));
    } else {
        $completion->andReturn(['choices' => [['message' => ['content' => 'How can we help?']]]]);
        app(ChatAnswerService::class)->answer($bot->load('tenant'), $current, 'Continue please');
    }
})->with([false, true]);

it('treats history search wildcards as literal characters', function () {
    $bot = Bot::factory()->create();
    $conversation = historyConversation($bot, null);
    historyMessage($conversation, 'Discount is 20%');
    historyMessage($conversation, 'Unrelated discussion');

    expect(array_column(app(VisitorHistory::class)->retrieve($bot, $conversation, '%'), 'content'))->toBe(['Discount is 20%']);
});
