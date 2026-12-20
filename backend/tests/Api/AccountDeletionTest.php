<?php

namespace App\Tests\Api;

use App\Entity\Business;
use App\Entity\SaleRecord;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Bundle\FrameworkBundle\Console\Application;

final class AccountDeletionTest extends ApiTestCase
{
    /**
     * A business of its own, so deleting it does not affect the other tests. Returns [id, owner token].
     */
    private function newBusiness(): array
    {
        $email = 'shop.' . bin2hex(random_bytes(4)) . '@example.com';
        [$status, $business] = $this->api('POST', '/api/businesses', $this->login('admin@example.com'), [
            'name' => 'Closing Shop', 'city' => 'Brasov', 'street' => 'Republicii', 'houseNumber' => '5',
            'phoneNumber' => '0711111113', 'businessTypeId' => $this->firstBusinessTypeId(),
            'email' => $email, 'password' => 'secret12',
            'openingHours' => self::nonStopHours(),
        ]);
        $this->assertSame(201, $status, json_encode($business));

        return [$business['id'], $this->login($email, 'secret12'), $email];
    }

    private function runDeletionCommand(): string
    {
        $tester = new CommandTester((new Application(static::$kernel))->find('app:businesses:delete-scheduled'));
        $tester->execute([]);

        return $tester->getDisplay();
    }

    public function testADeletedBusinessIsRemovedAtMidnightAndCustomersAreTold(): void
    {
        $admin = $this->login('admin@example.com');
        [$id, $owner, $ownerEmail] = $this->newBusiness();

        $sold = $this->createPackage($owner);
        $reserved = $this->createPackage($owner);
        $customer = $this->newCustomer();
        [, $soldOrder] = $this->api('POST', '/api/orders', $customer, ['packageId' => $sold['id']]);
        $this->api('POST', "/api/orders/{$soldOrder['id']}/fulfill", $owner);
        $this->api('POST', '/api/orders', $customer, ['packageId' => $reserved['id']]);
        $available = $this->createPackage($owner);

        [, $impactBefore] = $this->api('GET', '/api/impact/stats');

        // The admin deletes it: scheduled for the next midnight
        [$status, $data] = $this->api('DELETE', "/api/businesses/$id", $admin);
        $this->assertSame(200, $status);
        $this->assertSame((new \DateTimeImmutable('tomorrow'))->format(\DateTimeInterface::ATOM), $data['business']['scheduledDeletionAt']);
        $this->assertContains('Your business will be removed tonight ⚠️', $this->notificationTitles($owner));

        // Until then: offers hidden, no new packages or reservations, pickups still possible
        [, $list] = $this->api('GET', '/api/packages');
        $this->assertNotContains($available['id'], array_column($list['packages'], 'id'));
        $this->assertSame(409, $this->api('POST', '/api/orders', $this->newCustomer(), ['packageId' => $available['id']])[0]);
        $this->assertSame(409, $this->api('POST', '/api/packages', $owner, [
            'name' => 'Late box', 'description' => 'Too late now', 'price' => 10, 'categoryId' => $this->firstCategoryId(),
        ])[0]);

        // Nothing happens before midnight
        $this->runDeletionCommand();
        $this->assertSame(200, $this->api('GET', "/api/businesses/$id")[0]);

        // Midnight
        $em = $this->entityManager();
        $em->find(Business::class, $id)->setScheduledDeletionAt(new \DateTimeImmutable('-1 minute'));
        $em->flush();
        $this->assertStringContainsString('1 reservation(s) cancelled', $this->runDeletionCommand());

        $this->assertSame(404, $this->api('GET', "/api/businesses/$id")[0]);
        $this->assertSame(401, $this->api('POST', '/api/auth/login', null, ['email' => $ownerEmail, 'password' => 'secret12'])[0]);
        $this->assertContains(
            sprintf('Your reservation for the package "%s" was cancelled because "Closing Shop" is no longer on EcoRescue.', $reserved['name']),
            $this->notificationMessages($customer)
        );

        // The sales history stays in the platform's impact figures
        [, $impactAfter] = $this->api('GET', '/api/impact/stats');
        $this->assertGreaterThan(0, $impactBefore['packagesSaved']);
        $this->assertSame($impactBefore['packagesSaved'], $impactAfter['packagesSaved']);
        $this->assertSame($impactBefore['foodSavedKg'], $impactAfter['foodSavedKg']);
        $em->clear();
        $this->assertNotNull($em->getRepository(SaleRecord::class)->findOneBy(['packageName' => $sold['name'], 'business' => null]));
    }

    public function testTheAdminCanTakeBackADeletion(): void
    {
        $admin = $this->login('admin@example.com');
        [$id, $owner] = $this->newBusiness();

        $this->api('DELETE', "/api/businesses/$id", $admin);
        $this->assertSame(403, $this->api('POST', "/api/businesses/$id/cancel-deletion", $owner)[0]);

        [$status, $data] = $this->api('POST', "/api/businesses/$id/cancel-deletion", $admin);
        $this->assertSame(200, $status);
        $this->assertNull($data['business']['scheduledDeletionAt']);
        $this->createPackage($owner);
    }

    public function testCustomersCanDeleteTheirOwnAccount(): void
    {
        $business = $this->login('business@example.com');
        $email = 'bye.' . bin2hex(random_bytes(4)) . '@example.com';
        [, $registered] = $this->api('POST', '/api/auth/register', null, [
            'email' => $email, 'password' => 'secret12', 'firstName' => 'Bye', 'lastName' => 'Now', 'phoneNumber' => '0744444444',
        ]);
        $customer = $registered['token'];
        $package = $this->createPackage($business);
        $this->api('POST', '/api/orders', $customer, ['packageId' => $package['id']]);

        $this->assertSame(400, $this->api('DELETE', '/api/auth/account', $customer, ['password' => 'wrong'])[0]);
        [$status] = $this->api('DELETE', '/api/auth/account', $customer, ['password' => 'secret12']);
        $this->assertSame(200, $status);

        $this->assertSame(401, $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => 'secret12'])[0]);
        $this->assertContains('Reservation cancelled ⚠️', $this->notificationTitles($business));
        [, $list] = $this->api('GET', '/api/packages');
        $this->assertContains($package['id'], array_column($list['packages'], 'id'), 'The package is free again');

        $this->assertSame(403, $this->api('DELETE', '/api/auth/account', $business, ['password' => self::PASSWORD])[0]);
        $this->assertSame(403, $this->api('DELETE', '/api/auth/account', $this->login('admin@example.com'), ['password' => self::PASSWORD])[0]);
    }

    public function testWrongCurrentPasswordsAreLimited(): void
    {
        $customer = $this->newCustomer();
        for ($i = 0; $i < 5; $i++) {
            $this->assertSame(400, $this->api('PUT', '/api/auth/profile', $customer, ['newPassword' => 'another12', 'currentPassword' => 'wrong'])[0]);
        }
        $this->assertSame(429, $this->api('PUT', '/api/auth/profile', $customer, ['newPassword' => 'another12', 'currentPassword' => 'secret12'])[0]);
    }
}
