<?php

namespace App\Tests\Api;

final class PackageTest extends ApiTestCase
{
    public function testBusinessCreatesAPackageAndTheServerComputesTheDiscount(): void
    {
        $business = $this->login('business@example.com');
        $package = $this->createPackage($business, ['price' => 15, 'originalPrice' => 30, 'discountPercentage' => 90]);

        $this->assertSame(15.0, (float) $package['price']);
        $this->assertSame(50, (int) $package['discountPercentage'], 'The client-sent discount must be ignored');
        $this->assertFalse($package['isOrdered']);
    }

    public function testPackageInputIsValidated(): void
    {
        $business = $this->login('business@example.com');
        $valid = [
            'name' => 'Box', 'description' => 'A surprise test package', 'price' => 10, 'categoryId' => $this->firstCategoryId(),
        ];

        foreach ([
            'negative price' => ['price' => -5],
            'original price lower than price' => ['originalPrice' => 5],
            'fractional weight' => ['weightGrams' => 10.5],
            'name too long' => ['name' => str_repeat('a', 101)],
            'unknown category' => ['categoryId' => 999999],
        ] as $case => $override) {
            [$status] = $this->api('POST', '/api/packages', $business, $override + $valid);
            $this->assertSame(400, $status, "Expected 400 for: $case");
        }
    }

    public function testOnlyTheOwnerOrAnAdminCanEditAPackage(): void
    {
        $package = $this->createPackage($this->login('business@example.com'));
        $customer = $this->login('consumer@example.com');

        $this->assertSame(403, $this->api('PUT', "/api/packages/{$package['id']}", $customer, ['name' => 'Mine now'])[0]);
        $this->assertSame(200, $this->api('PUT', "/api/packages/{$package['id']}", $this->login('admin@example.com'), ['name' => 'Renamed by admin'])[0]);
    }

    public function testCityListCountsOnlyReservablePackages(): void
    {
        $business = $this->login('business@example.com');
        [, $me] = $this->api('GET', '/api/auth/me', $business);
        $city = $me['user']['business']['city'];

        $countFor = function () use ($city): int {
            [, $cities] = $this->api('GET', '/api/packages/cities');
            foreach ($cities as $row) {
                if ($row['city'] === $city) {
                    return $row['availablePackages'];
                }
            }
            $this->fail("City $city missing from /api/packages/cities");
        };

        $before = $countFor();
        $package = $this->createPackage($business);
        $this->assertSame($before + 1, $countFor(), 'A new package is counted');

        $this->api('POST', '/api/orders', $this->login('consumer@example.com'), ['packageId' => $package['id']]);
        $this->assertSame($before, $countFor(), 'A reserved package is no longer counted');
    }

    public function testReservedPackagesCannotBeEditedOrDeleted(): void
    {
        $business = $this->login('business@example.com');
        $package = $this->createPackage($business);
        $this->api('POST', '/api/orders', $this->login('consumer@example.com'), ['packageId' => $package['id']]);

        $this->assertSame(400, $this->api('PUT', "/api/packages/{$package['id']}", $business, ['name' => 'Changed'])[0]);
        $this->assertSame(400, $this->api('DELETE', "/api/packages/{$package['id']}", $business)[0]);
    }
}
