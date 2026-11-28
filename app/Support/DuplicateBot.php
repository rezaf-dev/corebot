<?php

namespace App\Support;

use App\Models\Bot;
use App\Models\KnowledgeSource;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DuplicateBot
{
    public function handle(Bot $bot): Bot
    {
        return DB::transaction(function () use ($bot): Bot {
            $copy = $bot->replicate(['public_key', 'identity_secret'])->withoutRelations();
            $copy->name = Str::limit($bot->name, 248, '').' (copy)';
            $copy->status = 'inactive';
            $copy->identity_secret = filled($bot->identity_secret) ? Str::random(64) : null;
            $copy->save();

            foreach ($bot->integrations()->cursor() as $integration) {
                $duplicate = $integration->replicate()->withoutRelations();
                $duplicate->bot_id = $copy->id;
                $duplicate->save();
            }

            foreach ($bot->knowledgeSources()->cursor() as $source) {
                $duplicate = $source->replicate()->withoutRelations();
                $duplicate->bot_id = $copy->id;

                if (in_array($source->status, ['queued', 'processing', 'draft'], true)) {
                    $duplicate->status = 'cancelled';
                    $duplicate->error_message = null;
                }

                $duplicate->save();
                $this->copyChunks($source, $duplicate);
            }

            return $copy;
        });
    }

    private function copyChunks(KnowledgeSource $source, KnowledgeSource $copy): void
    {
        foreach ($source->chunks()->cursor() as $chunk) {
            $duplicate = $chunk->replicate()->withoutRelations();
            $duplicate->bot_id = $copy->bot_id;
            $duplicate->knowledge_source_id = $copy->id;
            $duplicate->save();
        }
    }
}
