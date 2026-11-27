<?php

namespace App\Support;

use App\Models\Bot;
use App\Models\ChatConversation;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Throwable;

class WidgetIdentity
{
    /** @return array{sub: string, name?: string, email?: string, exp: int}|null */
    public function verify(Bot $bot, mixed $token): ?array
    {
        if ($token === null || $token === '') {
            return null;
        }

        try {
            if (! is_string($token) || strlen($token) > 8192 || ! filled($bot->identity_secret)) {
                throw new \UnexpectedValueException;
            }
            $parts = explode('.', $token);
            if (count($parts) !== 3) {
                throw new \UnexpectedValueException;
            }
            [$header, $payload, $signature] = $parts;
            $head = json_decode($this->decode($header), true, 16, JSON_THROW_ON_ERROR);
            $claims = json_decode($this->decode($payload), true, 16, JSON_THROW_ON_ERROR);
            if (! is_array($head) || ($head['alg'] ?? null) !== 'HS256' || isset($head['crit']) || ! is_array($claims)) {
                throw new \UnexpectedValueException;
            }
            if (! hash_equals(hash_hmac('sha256', $header.'.'.$payload, $bot->identity_secret, true), $this->decode($signature))) {
                throw new \UnexpectedValueException;
            }
            $now = now()->timestamp;
            if (! is_string($claims['sub'] ?? null) || trim($claims['sub']) === '' || strlen($claims['sub']) > 255
                || ($claims['aud'] ?? null) !== $bot->public_key
                || ! is_int($claims['iat'] ?? null) || ! is_int($claims['exp'] ?? null)
                || $claims['iat'] > $now || $claims['exp'] <= $now
                || $claims['exp'] <= $claims['iat'] || $claims['exp'] - $claims['iat'] > 900
                || (isset($claims['nbf']) && (! is_int($claims['nbf']) || $claims['nbf'] > $now))) {
                throw new \UnexpectedValueException;
            }
            $identity = ['sub' => $claims['sub'], 'exp' => $claims['exp']];
            foreach (['name', 'email'] as $key) {
                if (isset($claims[$key])) {
                    if (! is_string($claims[$key]) || strlen($claims[$key]) > 255) {
                        throw new \UnexpectedValueException;
                    }
                    $identity[$key] = $claims[$key];
                }
            }
            if (isset($identity['email']) && ! filter_var($identity['email'], FILTER_VALIDATE_EMAIL)) {
                throw new \UnexpectedValueException;
            }

            return $identity;
        } catch (Throwable) {
            throw ValidationException::withMessages(['identity_token' => 'The identity token is invalid or expired.']);
        }
    }

    public function authorize(Request $request, Bot $bot, ChatConversation $conversation): void
    {
        $identity = $this->verify($bot, $request->input('identity_token'));
        $subject = $conversation->verified_identity['sub'] ?? null;
        abort_unless($subject === ($identity['sub'] ?? null), 403, 'The conversation belongs to a different identity.');
        if ($identity !== null) {
            $conversation->verified_identity = $identity;
            $conversation->save();
        }
    }

    private function decode(string $value): string
    {
        if ($value === '' || ! preg_match('/\A[A-Za-z0-9_-]+\z/', $value)) {
            throw new \UnexpectedValueException;
        }
        $decoded = base64_decode(strtr($value, '-_', '+/'), true);
        if ($decoded === false || rtrim(strtr(base64_encode($decoded), '+/', '-_'), '=') !== $value) {
            throw new \UnexpectedValueException;
        }

        return $decoded;
    }
}
