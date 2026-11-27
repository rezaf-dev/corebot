<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateWidgetIdentityRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->isTenantAdmin() || $this->user()->isSuperAdmin();
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['identity_secret' => ['required', 'string', 'min:32', 'max:255']];
    }
}
