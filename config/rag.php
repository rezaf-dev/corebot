<?php

return [
    'query_embedding_cache_ttl' => (int) env('RAG_QUERY_EMBEDDING_CACHE_TTL', 3600),
    'context_max_bytes' => (int) env('RAG_CONTEXT_MAX_BYTES', 8000),
    'chunk_max_bytes' => (int) env('RAG_CHUNK_MAX_BYTES', 4000),
    'history_max_age_minutes' => (int) env('RAG_HISTORY_MAX_AGE_MINUTES', 30),
    'history_message_limit' => (int) env('RAG_HISTORY_MESSAGE_LIMIT', 20),
];
