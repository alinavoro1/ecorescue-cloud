<?php

namespace App\DataFixtures;

use App\Util\OpeningHours;

/**
 * Realistic opening hours for the demo businesses: a non-stop shop, a bakery closed on Sundays,
 * a restaurant closed on Mondays, cafés that close in the evening, so the demo always shows
 * open and closed stores.
 */
final class DemoOpeningHours
{
    public const BY_BUSINESS = [
        'Green Bistro' => ['mon-sun' => '10:00-23:00'],
        'Sunrise Bakery' => ['mon-fri' => '07:00-19:00', 'sat' => '07:00-15:00', 'sun' => null],
        'Coffee Corner' => ['mon-fri' => '07:30-20:00', 'sat-sun' => '09:00-18:00'],
        'Fresh Market' => ['mon-sun' => '00:00-24:00'],
        'La Mama Trattoria' => ['mon' => null, 'tue-sun' => '12:00-23:00'],
        'Napoca Bakehouse' => ['mon-sat' => '06:30-18:00', 'sun' => '08:00-13:00'],
        'Someș Bistro' => ['mon-sun' => '11:00-23:00'],
        'Bega Market' => ['mon-sat' => '07:00-22:00', 'sun' => '08:00-20:00'],
        'Copou Café' => ['mon-fri' => '08:00-21:00', 'sat-sun' => '09:00-21:00'],
        'Bucovina Bakery' => ['mon-sat' => '06:00-19:00', 'sun' => null],
        'Tâmpa Grill' => ['mon' => null, 'tue-sun' => '12:00-23:30'],
    ];

    /** Used for any other business */
    public const DEFAULT = ['mon-sat' => '08:00-22:00', 'sun' => '09:00-20:00'];

    public static function forBusiness(?string $name): array
    {
        return self::build(self::BY_BUSINESS[$name] ?? self::DEFAULT);
    }

    /**
     * ['mon-fri' => '07:00-19:00', 'sun' => null] → the stored format of App\Util\OpeningHours.
     */
    public static function build(array $spec): array
    {
        $keys = array_keys(OpeningHours::DAYS);
        $input = [];
        foreach ($spec as $range => $times) {
            [$from, $to] = array_pad(explode('-', $range), 2, null);
            $to ??= $from;
            for ($i = array_search($from, $keys, true); $i <= array_search($to, $keys, true); $i++) {
                [$open, $close] = $times !== null ? explode('-', $times) : [null, null];
                $input[$keys[$i]] = $times !== null ? ['open' => $open, 'close' => $close] : null;
            }
        }

        [$hours, $error] = OpeningHours::normalize($input);
        if ($error) {
            throw new \LogicException($error);
        }

        return $hours;
    }

    /**
     * A past reservation that respects the opening hours: reserved while the store was open (on $day,
     * or the closest earlier day it was open), picked up before the deadline.
     *
     * @return array{0: \DateTimeImmutable, 1: \DateTimeImmutable, 2: \DateTimeImmutable} [reserved at, pickup deadline, picked up at]
     */
    public static function pastReservation(array $hours, \DateTimeImmutable $day): array
    {
        for ($i = 0; $i < 7; $i++) {
            $date = $day->modify(sprintf('-%d days', $i));
            $today = $hours[strtolower($date->format('D'))] ?? null;
            if (!$today) {
                continue;
            }

            [$openH, $openM] = array_map('intval', explode(':', $today['open']));
            $open = $date->setTime($openH, $openM);
            if ($today['close'] === '24:00') {
                $close = $date->setTime(0, 0)->modify('+1 day');
            } else {
                [$closeH, $closeM] = array_map('intval', explode(':', $today['close']));
                $close = $date->setTime($closeH, $closeM);
            }

            // At least half an hour before closing, so there is time to pick it up
            $latestMinute = max(0, intdiv($close->getTimestamp() - $open->getTimestamp(), 60) - 30);
            $reservedAt = $open->modify(sprintf('+%d minutes', mt_rand(0, $latestMinute)));
            $deadline = OpeningHours::pickupDeadline($hours, $reservedAt);
            $minutesLeft = max(10, intdiv($deadline->getTimestamp() - $reservedAt->getTimestamp(), 60));
            $pickedUpAt = $reservedAt->modify(sprintf('+%d minutes', mt_rand(5, $minutesLeft)));

            return [$reservedAt, $deadline, $pickedUpAt];
        }

        throw new \LogicException('The business is never open.');
    }
}
