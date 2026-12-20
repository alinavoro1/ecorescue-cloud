<?php

namespace App\Util;

/**
 * Weekly opening hours of a business and the rules that depend on them.
 *
 * Stored as ['mon' => ['open' => '08:00', 'close' => '20:00'], ..., 'sun' => null] (null = closed that day).
 * 'close' may be '24:00' (until midnight); a day that ends at 24:00 followed by a day that starts at 00:00
 * is one continuous opening, so '00:00'-'24:00' every day means a non-stop store.
 * An empty array means no hours were set (older data): the store is treated as always open.
 */
final class OpeningHours
{
    public const DAYS = [
        'mon' => 'Monday',
        'tue' => 'Tuesday',
        'wed' => 'Wednesday',
        'thu' => 'Thursday',
        'fri' => 'Friday',
        'sat' => 'Saturday',
        'sun' => 'Sunday',
    ];

    /** How long a customer has to pick up a reservation (never later than the closing time) */
    public const PICKUP_WINDOW = '+2 hours';

    /** No reservations in the last minutes before closing: there would be no time left to pick them up */
    public const LAST_RESERVATION_MINUTES = 15;

    /**
     * Validates opening hours sent by a form and returns them in the stored format.
     *
     * @return array{0: ?array, 1: ?string} [hours, error message]
     */
    public static function normalize(mixed $input): array
    {
        if (!is_array($input)) {
            return [null, 'Please set the opening hours for every day of the week.'];
        }

        $hours = [];
        foreach (self::DAYS as $key => $dayName) {
            if (!array_key_exists($key, $input)) {
                return [null, sprintf('Please set the opening hours for %s.', $dayName)];
            }

            $day = $input[$key];
            if ($day === null || $day === false || (is_array($day) && !empty($day['closed']))) {
                $hours[$key] = null;
                continue;
            }

            $open = is_array($day) ? (string) ($day['open'] ?? '') : '';
            $close = is_array($day) ? (string) ($day['close'] ?? '') : '';
            if (!self::isTime($open) || $open === '24:00' || !self::isTime($close) || $close === '00:00') {
                return [null, sprintf('%s: enter the opening and closing time as HH:MM.', $dayName)];
            }
            if ($open >= $close) {
                return [null, sprintf('%s: the closing time must be after the opening time.', $dayName)];
            }

            $hours[$key] = ['open' => $open, 'close' => $close];
        }

        if (array_filter($hours) === []) {
            return [null, 'The business must be open on at least one day of the week.'];
        }

        return [$hours, null];
    }

    /**
     * The moment the store closes, if it is open at $at; null when it is closed.
     */
    public static function closingTime(array $hours, \DateTimeImmutable $at): ?\DateTimeImmutable
    {
        if ($hours === []) {
            return $at->modify('+7 days');
        }

        $today = $hours[self::dayKey($at)] ?? null;
        $close = $today ? self::at($at, $today['close']) : null;
        $openedToday = $today && $at >= self::at($at, $today['open']) && $at < $close;

        if (!$openedToday) {
            return null;
        }

        // An opening that runs until midnight continues if the next day starts at 00:00
        for ($i = 0; $i < 7 && $close->format('H:i') === '00:00'; $i++) {
            $next = $hours[self::dayKey($close)] ?? null;
            if (!$next || $next['open'] !== '00:00') {
                break;
            }
            $close = self::at($close, $next['close']);
        }

        return $close;
    }

    public static function isOpen(array $hours, \DateTimeImmutable $at): bool
    {
        return self::closingTime($hours, $at) !== null;
    }

    /**
     * The next moment the store opens after $at, within a week (null if it never opens).
     */
    public static function nextOpening(array $hours, \DateTimeImmutable $at): ?\DateTimeImmutable
    {
        for ($i = 0; $i <= 7; $i++) {
            $date = $at->modify(sprintf('+%d days', $i))->setTime(0, 0);
            $day = $hours[self::dayKey($date)] ?? null;
            if (!$day) {
                continue;
            }
            $open = self::at($date, $day['open']);
            if ($open > $at && !self::isOpen($hours, $open->modify('-1 minute'))) {
                return $open;
            }
        }

        return null;
    }

    /**
     * Until when a reservation made at $at can be picked up: two hours, but not after closing.
     * Null when no reservation is possible (closed, or closing in a few minutes).
     */
    public static function pickupDeadline(array $hours, \DateTimeImmutable $at): ?\DateTimeImmutable
    {
        $close = self::closingTime($hours, $at);
        if ($close === null || $close <= $at->modify(sprintf('+%d minutes', self::LAST_RESERVATION_MINUTES))) {
            return null;
        }

        return min($at->modify(self::PICKUP_WINDOW), $close);
    }

    /**
     * Open/closed information shown next to a business or its packages.
     */
    public static function status(array $hours, \DateTimeImmutable $at): array
    {
        $close = self::closingTime($hours, $at);
        $nextOpening = $close === null ? self::nextOpening($hours, $at) : null;

        return [
            'isOpenNow' => $close !== null,
            // Not shown for non-stop stores
            'closesAt' => $close !== null && $close < $at->modify('+1 day') ? $close->format('H:i') : null,
            'opensAt' => $nextOpening?->format(\DateTimeInterface::ATOM),
            'opensAtLabel' => $nextOpening ? self::describeMoment($nextOpening, $at) : null,
        ];
    }

    /**
     * "today at 08:00", "tomorrow at 08:00", "Monday at 08:00".
     */
    public static function describeMoment(\DateTimeImmutable $moment, \DateTimeImmutable $now): string
    {
        $days = (int) $now->setTime(0, 0)->diff($moment->setTime(0, 0))->format('%r%a');
        $day = match ($days) {
            0 => 'today',
            1 => 'tomorrow',
            default => $moment->format('l'),
        };

        return $day . ' at ' . $moment->format('H:i');
    }

    private static function dayKey(\DateTimeImmutable $date): string
    {
        return strtolower($date->format('D'));
    }

    private static function at(\DateTimeImmutable $date, string $time): \DateTimeImmutable
    {
        if ($time === '24:00') {
            return $date->setTime(0, 0)->modify('+1 day');
        }
        [$h, $m] = array_map('intval', explode(':', $time));

        return $date->setTime($h, $m);
    }

    private static function isTime(string $value): bool
    {
        return $value === '24:00' || (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value);
    }
}
