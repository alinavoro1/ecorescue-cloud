<?php

namespace App\Tests\Api;

final class OpeningHoursTest extends ApiTestCase
{
    private function setHours(string $businessToken, array $hours): array
    {
        [, $me] = $this->api('GET', '/api/auth/me', $businessToken);
        $id = $me['user']['business']['id'];
        [$status, $business] = $this->api('PUT', "/api/businesses/$id", $businessToken, ['openingHours' => $hours]);
        $this->assertSame(200, $status, json_encode($business));

        return $business;
    }

    /**
     * Open only on the day after tomorrow, so the store is closed now.
     */
    private static function closedTodayAndTomorrow(): array
    {
        $hours = array_fill_keys(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], null);
        $hours[strtolower((new \DateTimeImmutable('+2 days'))->format('D'))] = ['open' => '09:00', 'close' => '17:00'];

        return $hours;
    }

    public function testInvalidHoursAreRejected(): void
    {
        $business = $this->login('business@example.com');
        [, $me] = $this->api('GET', '/api/auth/me', $business);
        $id = $me['user']['business']['id'];

        $hours = self::hoursEveryDay('18:00', '09:00');
        [$status, $data] = $this->api('PUT', "/api/businesses/$id", $business, ['openingHours' => $hours]);
        $this->assertSame(400, $status);
        $this->assertStringContainsString('closing time must be after', $data['error']);

        [$status] = $this->api('POST', '/api/businesses', $this->login('admin@example.com'), [
            'name' => 'No Hours Cafe', 'city' => 'Iasi', 'street' => 'Main', 'houseNumber' => '2',
            'phoneNumber' => '0711111112', 'businessTypeId' => $this->firstBusinessTypeId(),
        ]);
        $this->assertSame(400, $status, 'A new business needs opening hours');
    }

    public function testClosedStoresTakeNoReservationsAndAreListedLast(): void
    {
        $business = $this->login('business@example.com');
        $package = $this->createPackage($business);
        $saved = $this->setHours($business, self::closedTodayAndTomorrow());
        $this->assertFalse($saved['openStatus']['isOpenNow']);

        [$status, $data] = $this->api('POST', '/api/orders', $this->newCustomer(), ['packageId' => $package['id']]);
        $this->assertSame(409, $status);
        $this->assertStringContainsString('is closed right now', $data['error']);
        $this->assertStringContainsString('You can reserve again', $data['error']);

        // Still listed, after the packages of open stores
        [, $list] = $this->api('GET', '/api/packages');
        $ids = array_column($list['packages'], 'id');
        $this->assertContains($package['id'], $ids);
        $open = array_map(fn ($p) => $p['business']['openStatus']['isOpenNow'], $list['packages']);
        $this->assertSame($open, array_values(array_merge(array_filter($open), array_filter($open, fn ($o) => !$o))), 'Open stores first');

        $this->setHours($business, self::nonStopHours());
    }

    public function testThePickupDeadlineEndsAtClosingTime(): void
    {
        $now = new \DateTimeImmutable();
        $closing = $now->modify('+45 minutes');
        if ($closing->format('Y-m-d') !== $now->format('Y-m-d')) {
            $this->markTestSkipped('Needs the closing time to be on the same day.');
        }

        $business = $this->login('business@example.com');
        $package = $this->createPackage($business);
        $this->setHours($business, self::hoursEveryDay('00:00', $closing->format('H:i')));

        [$status, $order] = $this->api('POST', '/api/orders', $this->newCustomer(), ['packageId' => $package['id']]);
        $this->assertSame(201, $status, json_encode($order));
        $this->assertSame(
            $closing->format('Y-m-d H:i'),
            (new \DateTimeImmutable($order['limitTime']))->format('Y-m-d H:i'),
            'Picked up by closing time, not two hours later'
        );

        $this->setHours($business, self::nonStopHours());
    }
}
