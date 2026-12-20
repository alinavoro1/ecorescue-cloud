<?php

namespace App\Tests\Api;

use App\Entity\SaleRecord;

final class ImpactTest extends ApiTestCase
{
    public function testPlatformStatsCountEachPickupOnce(): void
    {
        $fulfilled = $this->entityManager()->getRepository(SaleRecord::class)->count(['status' => 'fulfilled']);

        [$status, $stats] = $this->api('GET', '/api/impact/stats');
        $this->assertSame(200, $status);
        $this->assertSame($fulfilled, $stats['packagesSaved']);
    }

    public function testAPickupIsAddedToTheStats(): void
    {
        $business = $this->login('business@example.com');
        $customer = $this->login('consumer@example.com');
        [, $before] = $this->api('GET', '/api/impact/stats', $customer);

        $package = $this->createPackage($business, ['price' => 10, 'originalPrice' => 25]);
        [, $order] = $this->api('POST', '/api/orders', $customer, ['packageId' => $package['id']]);
        $this->api('POST', "/api/orders/{$order['id']}/fulfill", $business);

        [, $after] = $this->api('GET', '/api/impact/stats', $customer);
        $this->assertSame($before['packagesSaved'] + 1, $after['packagesSaved']);
        $this->assertEqualsWithDelta($before['moneySaved'] + 15, $after['moneySaved'], 0.01);
    }
}
