<?php

namespace App\Tests\Api;

/**
 * Each role can only do what it is allowed to.
 */
final class PermissionsTest extends ApiTestCase
{
    public function testVisitorsCanBrowseButNotChangeAnything(): void
    {
        $this->assertSame(200, $this->api('GET', '/api/packages')[0]);
        $this->assertSame(200, $this->api('GET', '/api/packages/cities')[0]);
        $this->assertSame(200, $this->api('GET', '/api/businesses')[0]);
        $this->assertSame(200, $this->api('GET', '/api/impact/stats')[0]);
        $this->assertSame(200, $this->api('GET', '/api/health')[0]);

        $this->assertSame(401, $this->api('POST', '/api/packages', null, ['name' => 'x'])[0]);
        $this->assertSame(401, $this->api('GET', '/api/consumers')[0]);
    }

    public function testCustomersCannotUseAdminOrBusinessFeatures(): void
    {
        $customer = $this->login('consumer@example.com');

        $this->assertSame(403, $this->api('GET', '/api/consumers', $customer)[0]);
        $this->assertSame(403, $this->api('POST', '/api/categories', $customer, ['name' => 'Hack'])[0]);
        $this->assertSame(403, $this->api('POST', '/api/packages', $customer, ['name' => 'Box'])[0]);
    }

    public function testBusinessesCannotTouchOtherBusinesses(): void
    {
        $business = $this->login('business@example.com');
        [, $me] = $this->api('GET', '/api/auth/me', $business);
        $ownId = $me['user']['business']['id'];

        [, $list] = $this->api('GET', '/api/businesses');
        $other = null;
        foreach ($list['businesses'] as $candidate) {
            if ($candidate['id'] !== $ownId) {
                $other = $candidate;
                break;
            }
        }
        $this->assertNotNull($other, 'The fixtures should contain more than one business');

        $this->assertSame(200, $this->api('GET', "/api/businesses/$ownId/dashboard", $business)[0]);
        $this->assertSame(403, $this->api('GET', "/api/businesses/{$other['id']}/dashboard", $business)[0]);
        $this->assertSame(403, $this->api('GET', "/api/businesses/{$other['id']}/stats", $business)[0]);
        $this->assertSame(403, $this->api('PUT', "/api/businesses/{$other['id']}", $business, ['name' => 'Taken over'])[0]);
        $this->assertSame(403, $this->api('DELETE', "/api/businesses/{$other['id']}", $business)[0]);
    }

    public function testPrivateBusinessDetailsAreOnlyForTheOwnerAndAdmins(): void
    {
        $business = $this->login('business@example.com');
        [, $me] = $this->api('GET', '/api/auth/me', $business);
        $ownId = $me['user']['business']['id'];

        [, $public] = $this->api('GET', "/api/businesses/$ownId");
        $this->assertArrayNotHasKey('userEmail', $public);

        [, $asOwner] = $this->api('GET', "/api/businesses/$ownId", $business);
        $this->assertSame('business@example.com', $asOwner['userEmail']);

        [, $asAdmin] = $this->api('GET', "/api/businesses/$ownId", $this->login('admin@example.com'));
        $this->assertArrayHasKey('userEmail', $asAdmin);
    }

    public function testCategoriesInUseCannotBeDeleted(): void
    {
        $admin = $this->login('admin@example.com');

        [$status] = $this->api('DELETE', '/api/categories/' . $this->firstCategoryId(), $admin);
        $this->assertSame(409, $status);

        [$status, $created] = $this->api('POST', '/api/categories', $admin, ['name' => 'Unused ' . uniqid()]);
        $this->assertSame(201, $status);
        $this->assertSame(200, $this->api('DELETE', '/api/categories/' . $created['id'], $admin)[0]);
    }

    public function testAdminCreatesABusinessWithALoginAccount(): void
    {
        $admin = $this->login('admin@example.com');
        [, $types] = $this->api('GET', '/api/business-types');

        [$status, $business] = $this->api('POST', '/api/businesses', $admin, [
            'name' => 'Test Bakery', 'city' => 'Cluj-Napoca', 'street' => 'Main', 'houseNumber' => '1',
            'phoneNumber' => '0711111111', 'businessTypeId' => $types[0]['id'],
            'email' => 'test.bakery@example.com', 'password' => 'secret12',
            'openingHours' => self::hoursEveryDay('07:00', '19:00'),
        ]);
        $this->assertSame(201, $status);
        $this->assertSame(['open' => '07:00', 'close' => '19:00'], $business['openingHours']['mon']);
        $this->assertTrue($business['hasAccount']);
        $this->assertSame('test.bakery@example.com', $business['userEmail']);

        $this->assertNotEmpty($this->login('test.bakery@example.com', 'secret12'));
        [, $cities] = $this->api('GET', '/api/packages/cities');
        $this->assertContains('Cluj-Napoca', array_column($cities, 'city'));
    }
}
