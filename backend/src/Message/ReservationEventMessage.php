<?php

namespace App\Message;

use App\Entity\Order;

/**
 * Something happened to a reservation (created, cancelled, picked up, expired).
 *
 * It is a snapshot of the data the notifications need, so the worker can process it
 * even after the order row has been deleted (cancel / expiry). The API only dispatches
 * it; ReservationEventHandler creates the in-app notifications and sends the emails.
 * The transport comes from MESSENGER_TRANSPORT_DSN (database queue locally, Azure Service Bus in the cloud).
 */
final class ReservationEventMessage
{
    public const CREATED = 'created';
    public const CANCELLED = 'cancelled';
    public const FULFILLED = 'fulfilled';
    public const EXPIRED = 'expired';

    public const BY_CUSTOMER = 'customer';
    public const BY_BUSINESS = 'business';
    public const BY_ADMIN = 'admin';
    public const BY_ACCOUNT_DELETION = 'account_deletion';
    public const BY_CUSTOMER_ACCOUNT_DELETION = 'customer_account_deletion';
    public const BY_BUSINESS_DELETION = 'business_deletion';

    public function __construct(
        public readonly string $event,
        public readonly int $orderId,
        public readonly ?int $customerUserId,
        public readonly ?int $businessUserId,
        public readonly string $customerFirstName,
        public readonly string $customerFullName,
        public readonly string $businessName,
        public readonly string $packageName,
        public readonly ?int $packageId,
        public readonly float $price,
        public readonly string $pickupDeadline,
        public readonly ?string $fulfilledAt = null,
        public readonly ?string $cancelledBy = null,
    ) {
    }

    public static function fromOrder(Order $order, string $event, ?int $businessUserId, ?string $cancelledBy = null): self
    {
        $package = $order->getPackage();
        $consumer = $order->getConsumer();
        $firstName = $consumer?->getFirstName() ?: 'Customer';
        $fullName = trim(($consumer?->getFirstName() ?? '') . ' ' . ($consumer?->getLastName() ?? '')) ?: 'Customer';

        return new self(
            event: $event,
            orderId: (int) $order->getId(),
            customerUserId: $consumer?->getUser()?->getId(),
            businessUserId: $businessUserId,
            customerFirstName: $firstName,
            customerFullName: $fullName,
            businessName: $package?->getBusiness()?->getName() ?? 'the store',
            packageName: $package?->getName() ?? 'Package',
            packageId: $package?->getId(),
            price: (float) ($package?->getPrice() ?? 0),
            pickupDeadline: $order->getPickupDeadline()?->format('H:i') ?? '',
            fulfilledAt: $order->getFulfilledAt()?->format('d.m.Y H:i'),
            cancelledBy: $cancelledBy,
        );
    }
}
