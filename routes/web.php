<?php

use App\Http\Controllers\Admin\AiSettingsController;
use App\Http\Controllers\Admin\BotController;
use App\Http\Controllers\Admin\BotIntegrationController;
use App\Http\Controllers\Admin\ChatLogController;
use App\Http\Controllers\Admin\ConversationController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\KnowledgeResearchController;
use App\Http\Controllers\Admin\KnowledgeSourceController;
use App\Http\Controllers\Admin\LanguageSettingsController;
use App\Http\Controllers\Admin\StaffController;
use App\Http\Controllers\Admin\TenantController;
use App\Http\Controllers\Admin\WidgetInstallController;
use App\Http\Controllers\Admin\WorkspaceController;
use App\Http\Controllers\DemoController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\SupportRequestController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', fn () => auth()->check() ? redirect()->route('conversations.index') : Inertia::render('Welcome'))->name('home');

Route::get('/demo', DemoController::class)->name('demo');
Route::get('/widget-install/{bot:public_key}/preview', [WidgetInstallController::class, 'preview'])->name('widget.preview');
Route::post('/locale', [LocaleController::class, 'update'])->name('locale.update');

Route::post('/support-requests', [SupportRequestController::class, 'store'])
    ->middleware('throttle:support-request')
    ->name('support-requests.store');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/settings', [WorkspaceController::class, 'settings'])->name('settings.index');
    Route::get('/admin', [WorkspaceController::class, 'admin'])->name('admin.index');
    Route::get('/staff', [StaffController::class, 'index'])->name('staff.index');
    Route::post('/staff', [StaffController::class, 'store'])->name('staff.store');
    Route::put('/staff/{staff}', [StaffController::class, 'update'])->name('staff.update');
    Route::post('/staff/{staff}/setup', [StaffController::class, 'setup'])->name('staff.setup');

    Route::get('/logs', ChatLogController::class)->name('logs.index');

    Route::get('/dashboard', DashboardController::class)->name('dashboard');
    Route::get('/language-settings', [LanguageSettingsController::class, 'edit'])->name('language-settings.edit');
    Route::put('/language-settings', [LanguageSettingsController::class, 'update'])->name('language-settings.update');

    Route::get('/tenants', [TenantController::class, 'index'])->name('tenants.index');
    Route::post('/tenants', [TenantController::class, 'store'])->name('tenants.store');
    Route::put('/tenants/{tenant}', [TenantController::class, 'update'])->name('tenants.update');
    Route::delete('/tenants/{tenant}', [TenantController::class, 'destroy'])->name('tenants.destroy');

    Route::get('/ai-settings', [AiSettingsController::class, 'edit'])->name('ai-settings.edit');
    Route::put('/ai-settings', [AiSettingsController::class, 'update'])->name('ai-settings.update');
    Route::post('/ai-settings/test', [AiSettingsController::class, 'test'])->name('ai-settings.test');

    Route::post('/bots/{bot}/duplicate', [BotController::class, 'duplicate'])->name('bots.duplicate');
    Route::resource('bots', BotController::class)->except(['show']);
    Route::put('/bots/{bot}/integrations/identity', [BotIntegrationController::class, 'updateIdentity'])->name('bots.integrations.identity.update');
    Route::post('bots/{bot}/integrations', [BotIntegrationController::class, 'store'])->name('bots.integrations.store');
    Route::put('bots/{bot}/integrations/{integration}', [BotIntegrationController::class, 'update'])->name('bots.integrations.update');
    Route::delete('bots/{bot}/integrations/{integration}', [BotIntegrationController::class, 'destroy'])->name('bots.integrations.destroy');
    Route::post('bots/{bot}/integrations/{integration}/test', [BotIntegrationController::class, 'test'])->name('bots.integrations.test');

    Route::resource('knowledge-sources', KnowledgeSourceController::class)->only(['index', 'store', 'show', 'update', 'destroy']);
    Route::post('/knowledge-sources/research', [KnowledgeResearchController::class, 'store'])
        ->middleware('throttle:knowledge-research')
        ->name('knowledge-sources.research');
    Route::post('/knowledge-sources/{knowledgeSource}/reprocess', [KnowledgeSourceController::class, 'reprocess'])->name('knowledge-sources.reprocess');
    Route::post('/knowledge-sources/{knowledgeSource}/cancel', [KnowledgeSourceController::class, 'cancel'])->name('knowledge-sources.cancel');

    Route::post('/conversations/bulk-actions', [ConversationController::class, 'bulkAction'])->name('conversations.bulk-action');
    Route::get('/conversations', [ConversationController::class, 'index'])->name('conversations.index');
    Route::get('/conversations/{conversation}', [ConversationController::class, 'show'])->name('conversations.show')
        ->missing(fn () => redirect()->route('conversations.index'));
    Route::get('/conversations/{conversation}/messages', [ConversationController::class, 'messages'])->name('conversations.messages.index');
    Route::post('/conversations/{conversation}/messages', [ConversationController::class, 'storeMessage'])->name('conversations.messages.store');
    Route::patch('/conversations/{conversation}', [ConversationController::class, 'update'])->name('conversations.update');
    Route::delete('/conversations/{conversation}', [ConversationController::class, 'destroy'])->name('conversations.destroy');

    Route::get('/widget-install', WidgetInstallController::class)->name('widget.install');
    Route::put('/widget-install/{bot}', [WidgetInstallController::class, 'update'])->name('widget.install.update');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
});

require __DIR__.'/auth.php';
