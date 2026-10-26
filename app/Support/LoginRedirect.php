<?php

namespace App\Support;

use App\Models\Bot;
use App\Models\ChatConversation;
use App\Models\KnowledgeSource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class LoginRedirect
{
    public function destination(Request $request): string
    {
        $intended = $request->session()->pull('url.intended');

        return is_string($intended) && $this->isAccessible($request, $intended)
            ? $intended
            : route('conversations.index', absolute: false);
    }

    private function isAccessible(Request $request, string $intended): bool
    {
        $url = parse_url($intended);
        $root = parse_url(route('home'));

        if ($url === false || isset($url['user']) || isset($url['pass'])
            || (isset($url['host']) && ($url['host'] !== $root['host'] || ($url['port'] ?? null) !== ($root['port'] ?? null)))
            || (isset($url['scheme']) && ! in_array($url['scheme'], ['http', 'https'], true))
            || str_starts_with($intended, '//')) {
            return false;
        }

        $path = $url['path'] ?? '/';
        $basePath = rtrim($root['path'] ?? '', '/');
        if ($basePath !== '' && str_starts_with($path, $basePath.'/')) {
            $path = substr($path, strlen($basePath));
        }

        try {
            $route = Route::getRoutes()->match(Request::create($path, 'GET'));
        } catch (NotFoundHttpException|MethodNotAllowedHttpException) {
            return false;
        }

        $user = $request->user();
        $name = $route->getName();

        if ($name === 'conversations.show') {
            $id = $route->parameter('conversation');
            $conversation = ctype_digit((string) $id) ? ChatConversation::query()->find($id) : null;

            return $conversation !== null && Gate::forUser($user)->allows('view', $conversation);
        }

        if (in_array($name, ['conversations.index', 'profile.edit'], true)) {
            return true;
        }

        if (! $user->isAdmin()) {
            return false;
        }

        if (in_array($name, ['admin.index', 'tenants.index', 'language-settings.edit'], true)) {
            return $user->isSuperAdmin();
        }

        if ($name === 'ai-settings.edit') {
            return $user->isTenantAdmin();
        }

        if (in_array($name, ['bots.edit', 'knowledge-sources.show'], true)) {
            $query = $name === 'bots.edit' ? Bot::query() : KnowledgeSource::query();
            $parameter = $name === 'bots.edit' ? 'bot' : 'knowledge_source';
            $id = $route->parameter($parameter);

            return ctype_digit((string) $id) && app(TenantAccess::class)->scope($query, $user)->whereKey($id)->exists();
        }

        return in_array($name, ['settings.index', 'dashboard', 'bots.index', 'bots.create', 'knowledge-sources.index', 'widget.install', 'staff.index'], true);
    }
}
