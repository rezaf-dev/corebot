<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bots', function (Blueprint $table): void {
            $table->text('identity_secret')->nullable();
        });
        Schema::table('chat_conversations', function (Blueprint $table): void {
            $table->json('verified_identity')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('chat_conversations', function (Blueprint $table): void {
            $table->dropColumn('verified_identity');
        });
        Schema::table('bots', function (Blueprint $table): void {
            $table->dropColumn('identity_secret');
        });
    }
};
