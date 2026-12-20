<?php

namespace App\Tests\Unit;

use App\Util\OpeningHours;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class OpeningHoursTest extends TestCase
{
    private static function week(?array $weekdays, ?array $sat = null, ?array $sun = null): array
    {
        $hours = array_fill_keys(['mon', 'tue', 'wed', 'thu', 'fri'], $weekdays);

        return $hours + ['sat' => $sat, 'sun' => $sun];
    }

    private static function at(string $moment): \DateTimeImmutable
    {
        // 2026-12-21 is a Monday
        return new \DateTimeImmutable($moment);
    }

    public function testValidHoursAreNormalized(): void
    {
        [$hours, $error] = OpeningHours::normalize(self::week(['open' => '08:00', 'close' => '20:00'], ['open' => '09:00', 'close' => '24:00'], ['closed' => true]));

        $this->assertNull($error);
        $this->assertSame(['open' => '08:00', 'close' => '20:00'], $hours['mon']);
        $this->assertSame(['open' => '09:00', 'close' => '24:00'], $hours['sat']);
        $this->assertNull($hours['sun']);
    }

    public static function invalidHours(): iterable
    {
        yield 'not an array' => ['nope', 'every day'];
        yield 'missing day' => [['mon' => null], 'Tuesday'];
        yield 'bad time' => [self::week(['open' => '8', 'close' => '20:00']), 'HH:MM'];
        yield 'closes before opening' => [self::week(['open' => '20:00', 'close' => '08:00']), 'after the opening time'];
        yield 'never open' => [self::week(null), 'at least one day'];
    }

    #[DataProvider('invalidHours')]
    public function testInvalidHoursAreRejected(mixed $input, string $expectedError): void
    {
        [$hours, $error] = OpeningHours::normalize($input);

        $this->assertNull($hours);
        $this->assertStringContainsString($expectedError, (string) $error);
    }

    public function testOpenAndClosedMoments(): void
    {
        $hours = self::week(['open' => '08:00', 'close' => '17:00']);

        $this->assertFalse(OpeningHours::isOpen($hours, self::at('2026-12-21 07:59')));
        $this->assertTrue(OpeningHours::isOpen($hours, self::at('2026-12-21 08:00')));
        $this->assertFalse(OpeningHours::isOpen($hours, self::at('2026-12-21 17:00')));
        $this->assertFalse(OpeningHours::isOpen($hours, self::at('2026-12-26 12:00')), 'Closed on Saturday');
    }

    public function testThePickupDeadlineNeverPassesTheClosingTime(): void
    {
        $hours = self::week(['open' => '08:00', 'close' => '17:00']);

        $this->assertEquals(self::at('2026-12-21 12:00'), OpeningHours::pickupDeadline($hours, self::at('2026-12-21 10:00')));
        $this->assertEquals(self::at('2026-12-21 17:00'), OpeningHours::pickupDeadline($hours, self::at('2026-12-21 16:00')));
        $this->assertNull(OpeningHours::pickupDeadline($hours, self::at('2026-12-21 16:50')), 'Too close to closing');
        $this->assertNull(OpeningHours::pickupDeadline($hours, self::at('2026-12-21 20:00')), 'Closed');
    }

    public function testNonStopStoresStayOpenOverMidnight(): void
    {
        $hours = self::week(['open' => '00:00', 'close' => '24:00'], ['open' => '00:00', 'close' => '24:00'], ['open' => '00:00', 'close' => '24:00']);

        $this->assertEquals(self::at('2026-12-22 01:00'), OpeningHours::pickupDeadline($hours, self::at('2026-12-21 23:00')));
        $this->assertNull(OpeningHours::status($hours, self::at('2026-12-21 23:00'))['closesAt']);
    }

    public function testTheNextOpeningIsDescribedForCustomers(): void
    {
        $hours = self::week(['open' => '08:00', 'close' => '17:00']);

        $friday = self::at('2026-12-25 18:00');
        $status = OpeningHours::status($hours, $friday);
        $this->assertFalse($status['isOpenNow']);
        $this->assertSame('Monday at 08:00', $status['opensAtLabel']);

        $this->assertSame('tomorrow at 08:00', OpeningHours::status($hours, self::at('2026-12-21 18:00'))['opensAtLabel']);
        $this->assertSame('today at 08:00', OpeningHours::status($hours, self::at('2026-12-21 06:00'))['opensAtLabel']);
        $this->assertSame('17:00', OpeningHours::status($hours, self::at('2026-12-21 09:00'))['closesAt']);
    }
}
