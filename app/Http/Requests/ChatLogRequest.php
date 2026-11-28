<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ChatLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->hasWorkspaceAccess() && $this->user()->isAdmin();
    }

    public function rules(): array
    {
        return [
            'type' => ['nullable', 'in:integrations,knowledge,ai'],
            'search' => ['nullable', 'string', 'max:200'],
            'bot_id' => ['nullable', 'integer', 'min:1'],
            'conversation_id' => ['nullable', 'integer', 'min:1'],
            'outcome' => ['nullable', 'in:success,error,pending'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', ...($this->filled('from') ? ['after_or_equal:from'] : [])],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
