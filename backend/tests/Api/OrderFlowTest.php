<?php

namespace App\Tests\Api;

use App\Entity\Order;
use App\Entity\SaleRecord;

/**
 * Reservation lifecycle: reserve, pick up, cancel, expire, and the notifications sent by the worker.
 */
final class OrderFlowTest extends ApiTestCase
{
    private function notificationTitles(string $token): array
    {
        [, $data] = $this->api('GET', '/api/notifications', $token);

        return array_column($data['notifications'], 'title');
    }

    public function testReservePickUpAndNotify(): void
    {
        $business = $this->login('business@example.com');
        $customer = $this->newCustomer();
        $package = $this->createPackage($business);

        [$status, $order] = $this->api('POST', '/api/orders', $customer, ['packageId' => $package['id']]);
        $this->assertSame(201, $status);

        // The package cannot be reserved twice
        [$status] = $this->api('POST', '/api/orders', $this->newCustomer(), ['packageId' => $package['id']]);
        $this->assertSame(409, $status);

        $this->assertContains('Reservation confirmed! 🎉', $this->notificationTitles($customer));
        $this->assertContains('New reservation received! 📦', $this->notificationTitles($business));

        // A customer cannot mark the order as picked up, the business can
        $this->assertSame(403, $this->api('POST', "/api/orders/{$order['id']}/fulfill", $customer)[0]);
        [$status, $fulfilled] = $this->api('POST', "/api/orders/{$order['id']}/fulfill", $business);
        $this->assertSame(200, $status);
        $this->assertTrue($fulfilled['isFulfilled']);
        $this->assertContains('Order completed! 🌿', $this->notificationTitles($customer));

        // A picked-up order is in the sale history once and cannot be cancelled any more
        $records = $this->entityManager()->getRepository(SaleRecord::class)->findBy(['packageName' => $package['name'], 'status' => 'fulfilled']);
        $this->assertCount(1, $records);
        $this->assertSame(409, $this->api('POST', "/api/orders/{$order['id']}/cancel", $customer)[0]);
        $this->assertSame(409, $this->api('POST', "/api/orders/{$order['id']}/fulfill", $business)[0], 'Already fulfilled');
    }

    public function testCancellingFreesThePackageAndTellsTheBusinessWhoCancelled(): void
    {
        $business = $this->login('business@example.com');
        $customer = $this->newCustomer();
        $package = $this->createPackage($business);

        [, $order] = $this->api('POST', '/api/orders', $customer, ['packageId' => $package['id']]);
        $this->assertSame(200, $this->api('POST', "/api/orders/{$order['id']}/cancel", $customer)[0]);

        $this->assertContains('Reservation cancelled ⚠️', $this->notificationTitles($customer));
        $this->assertContains('Reservation cancelled by the customer ⚠️', $this->notificationTitles($business));

        // The package can be reserved again
        [, $again] = $this->api('POST', '/api/orders', $customer, ['packageId' => $package['id']]);
        $this->assertSame(200, $this->api('POST', "/api/orders/{$again['id']}/cancel", $this->login('admin@example.com'))[0]);
        $this->assertContains('Reservation cancelled by an administrator ⚠️', $this->notificationTitles($business));
    }

    public function testOthersCannotSeeOrCancelSomeoneElsesOrder(): void
    {
        $package = $this->createPackage($this->login('business@example.com'));
        [, $order] = $this->api('POST', '/api/orders', $this->newCustomer(), ['packageId' => $package['id']]);

        [, $registered] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'stranger@example.com', 'password' => 'secret12', 'firstName' => 'Other', 'lastName' => 'Person', 'phoneNumber' => '0722222222',
        ]);
        $this->assertSame(403, $this->api('GET', "/api/orders/{$order['id']}", $registered['token'])[0]);
        $this->assertSame(403, $this->api('POST', "/api/orders/{$order['id']}/cancel", $registered['token'])[0]);
    }

    public function testReservationsExpireAfterTwoHours(): void
    {
        $business = $this->login('business@example.com');
        $customer = $this->newCustomer();
        $package = $this->createPackage($business);
        [, $order] = $this->api('POST', '/api/orders', $customer, ['packageId' => $package['id']]);

        // Pretend the reservation was made 3 hours ago
        $em = $this->entityManager();
        $em->getRepository(Order::class)->find($order['id'])->setCreatedAt(new \DateTimeImmutable('-3 hours'));
        $em->flush();

        $this->assertSame(409, $this->api('POST', "/api/orders/{$order['id']}/fulfill", $business)[0], 'Too late to hand over');

        static::getContainer()->get(\App\Service\ReservationExpiryService::class)->expireOverdueReservations();

        $this->assertSame(404, $this->api('GET', "/api/orders/{$order['id']}", $customer)[0]);
        $this->assertContains('Reservation expired ⌛', $this->notificationTitles($customer));
        $this->assertContains('Reservation expired ⌛', $this->notificationTitles($business));

        [, $public] = $this->api('GET', '/api/packages');
        $this->assertContains($package['id'], array_column($public['packages'], 'id'), 'The package is available again');
    }

    public function testDeletingACustomerKeepsPickedUpOrders(): void
    {
        $business = $this->login('business@example.com');
        [, $registered] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'leaving@example.com', 'password' => 'secret12', 'firstName' => 'Leaving', 'lastName' => 'Customer', 'phoneNumber' => '0733333333',
        ]);
        $leaving = $registered['token'];

        $active = $this->createPackage($business);
        $pickedUp = $this->createPackage($business);
        [, $activeOrder] = $this->api('POST', '/api/orders', $leaving, ['packageId' => $active['id']]);
        [, $doneOrder] = $this->api('POST', '/api/orders', $leaving, ['packageId' => $pickedUp['id']]);
        $this->api('POST', "/api/orders/{$doneOrder['id']}/fulfill", $business);

        $consumerId = $registered['user']['consumer']['id'];
        $this->assertSame(200, $this->api('DELETE', "/api/consumers/$consumerId", $this->login('admin@example.com'))[0]);

        [, $public] = $this->api('GET', '/api/packages');
        $ids = array_column($public['packages'], 'id');
        $this->assertContains($active['id'], $ids, 'The active reservation was cancelled');
        $this->assertNotContains($pickedUp['id'], $ids, 'A picked-up package must not come back');

        [$status, $kept] = $this->api('GET', "/api/orders/{$doneOrder['id']}", $business);
        $this->assertSame(200, $status);
        $this->assertNull($kept['consumer']);
        $this->assertSame(404, $this->api('GET', "/api/orders/{$activeOrder['id']}", $business)[0]);
    }

    public function testACustomerCanHoldAtMostThreeReservations(): void
    {
        $business = $this->login('business@example.com');
        $customer = $this->newCustomer();

        $orders = [];
        for ($i = 0; $i < 3; $i++) {
            [$status, $orders[]] = $this->api('POST', '/api/orders', $customer, ['packageId' => $this->createPackage($business)['id']]);
            $this->assertSame(201, $status);
        }

        $fourth = $this->createPackage($business);
        [$status, $error] = $this->api('POST', '/api/orders', $customer, ['packageId' => $fourth['id']]);
        $this->assertSame(409, $status);
        $this->assertStringContainsString('at most 3 active reservations', $error['error']);

        // A picked-up order no longer counts
        $this->api('POST', "/api/orders/{$orders[0]['id']}/fulfill", $business);
        [$status] = $this->api('POST', '/api/orders', $customer, ['packageId' => $fourth['id']]);
        $this->assertSame(201, $status);
    }
}
