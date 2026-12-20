<?php

namespace App\Util;

/**
 * Shared validation rules for API input.
 * Every method returns an error message, or null when the value is valid.
 */
final class InputValidator
{
    public const MIN_PASSWORD_LENGTH = 6;

    public static function email(string $email): ?string
    {
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return 'Please enter a valid email address.';
        }
        if (mb_strlen($email) > 180) {
            return 'The email address is too long (max 180 characters).';
        }

        return null;
    }

    public static function password(string $password): ?string
    {
        if (mb_strlen($password) < self::MIN_PASSWORD_LENGTH) {
            return sprintf('The password must be at least %d characters long.', self::MIN_PASSWORD_LENGTH);
        }
        if (strlen($password) > 4096) {
            return 'The password is too long.';
        }

        return null;
    }

    /**
     * Romanian phone number: 0XXXXXXXXX, 40XXXXXXXXX or +40XXXXXXXXX (spaces and dashes allowed).
     */
    public static function phone(string $phone): ?string
    {
        $digits = preg_replace('/[\s-]+/', '', $phone);
        if (!preg_match('/^(\+40|40|0)\d{9}$/', $digits)) {
            return 'Please enter a valid phone number (e.g. 0722 123 456 or +40 722 123 456).';
        }

        return null;
    }

    public static function text(string $label, string $value, int $maxLength, int $minLength = 1): ?string
    {
        $length = mb_strlen(trim($value));
        if ($length < $minLength) {
            return $minLength <= 1
                ? sprintf('%s is required.', $label)
                : sprintf('%s must be at least %d characters long.', $label, $minLength);
        }
        if ($length > $maxLength) {
            return sprintf('%s is too long (max %d characters).', $label, $maxLength);
        }

        return null;
    }

    /**
     * Returns the first error of the list, or null if all values are valid.
     */
    public static function first(?string ...$errors): ?string
    {
        foreach ($errors as $error) {
            if ($error !== null) {
                return $error;
            }
        }

        return null;
    }
}
