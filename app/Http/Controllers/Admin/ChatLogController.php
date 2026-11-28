<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\ChatLogRequest;
use App\Models\AiUsageLog;
use App\Models\Bot;
use App\Models\IntegrationActionLog;
use App\Models\RetrievalLog;
use App\Support\TenantAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class ChatLogController extends Controller
{
    public function __invoke(ChatLogRequest $request, TenantAccess $access): Response
    {
        $filters = $request->validated();
        $type = $filters['type'] ?? 'integrations';
        $query = $access->scope(match ($type) {
            'knowledge' => RetrievalLog::query(),
            'ai' => AiUsageLog::query()->with('bot:id,name'),
            default => IntegrationActionLog::query()->with(['integration:id,name,type', 'bot:id,name']),
        }, $request->user());

        foreach (['bot_id', 'conversation_id'] as $column) {
            $query->when($filters[$column] ?? null, fn (Builder $query, $value) => $query->where($column, $value));
        }
        $query->when($filters['from'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '>=', $date.' 00:00:00'))
            ->when($filters['to'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '<', Carbon::parse($date)->addDay()->toDateString()));
        $errorColumn = $type === 'ai' ? 'error_message' : 'error';
        if ($type !== 'knowledge' && ($filters['outcome'] ?? null)) {
            match ($filters['outcome']) {
                'error' => $query->whereNotNull($errorColumn),
                'pending' => $type === 'integrations' ? $query->whereNull('completed_at')->whereNull('error')->whereNull('response_status') : $query->whereRaw('1 = 0'),
                default => $query->whereNull($errorColumn)->when($type === 'integrations', fn (Builder $query) => $query->where(fn (Builder $query) => $query->whereNotNull('completed_at')->orWhereNotNull('response_status'))),
            };
        }
        $query->when($filters['search'] ?? null, function (Builder $query, string $search) use ($type): void {
            $columns = match ($type) {
                'knowledge' => ['query', 'context_text'],
                'ai' => ['model', 'provider', 'type', 'error_message'],
                default => ['tool_name', 'request_payload', 'request_details', 'response_body', 'error'],
            };
            $query->where(function (Builder $query) use ($columns, $search, $type): void {
                foreach ($columns as $column) {
                    if (in_array($column, ['request_payload', 'request_details'], true)) {
                        $columnSql = $query->getQuery()->getGrammar()->wrap($column);
                        $cast = $query->getConnection()->getDriverName() === 'mysql' ? 'CHAR' : 'TEXT';
                        $query->orWhereRaw('CAST('.$columnSql.' AS '.$cast.') LIKE ?', ['%'.$search.'%']);
                    } else {
                        $query->orWhere($column, 'like', '%'.$search.'%');
                    }
                }
                if ($type === 'integrations') {
                    $query->orWhereHas('integration', fn (Builder $query) => $query->where('name', 'like', '%'.$search.'%'));
                }
            });
        });

        return Inertia::render('Logs/Index', [
            'filters' => [...$filters, 'type' => $type],
            'logs' => $query->orderByDesc('created_at')->orderByDesc('id')->paginate(25)->withQueryString(),
            'bots' => $access->scope(Bot::query(), $request->user())->orderBy('name')->get(['id', 'name']),
        ]);
    }
}
