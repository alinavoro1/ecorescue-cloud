<?php

namespace App\Service;

use App\Entity\Notification;
use App\Entity\Order;
use App\Entity\SaleRecord;
use App\Entity\User;
use App\Repository\OrderRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Cancels reservations that were not picked up within the 2h pickup window,
 * keeps them in the sale history and notifies the customer and the business.
 */
final class ReservationExpiryService
{
    public function __construct(
        private readonly OrderRepository $orderRepository,
        private readonly UserRepository $userRepository,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    /**
     * @return int number of reservations that expired
     */
    public function expireOverdueReservations(): int
    {
        /** @var Order[] $expiredOrders */
        $expiredOrders = $this->orderRepository->createQueryBuilder('o')
            ->where('o.fulfilled_at IS NULL')
            ->andWhere('o.created_at < :threshold')
            ->setParameter('threshold', new \DateTimeImmutable('-2 hours'))
            ->getQuery()
            ->getResult();

        if ($expiredOrders === []) {
            return 0;
        }

        foreach ($expiredOrders as $order) {
            $package = $order->getPackage();
            $business = $package?->getBusiness();
            $packageName = $package?->getName() ?? 'Package';

            if ($package && $business) {
                $this->entityManager->persist(SaleRecord::fromOrder($order, 'cancelled'));
            }

            $consumerUser = $order->getConsumer()?->getUser();
            if ($consumerUser) {
                $this->notify(
                    $consumerUser,
                    sprintf(
                        'Your reservation for the package "%s" from "%s" expired because it was not picked up within 2 hours.',
                        $packageName,
                        $business?->getName() ?? 'the store'
                    ),
                    $order
                );
            }

            $businessUser = $business ? $this->userRepository->findOneBy(['business' => $business]) : null;
            if ($businessUser) {
                $this->notify(
                    $businessUser,
                    sprintf(
                        'Reservation #%d for the package "%s" was not picked up in time. The package is available again while it is still valid.',
                        $order->getId(),
                        $packageName
                    ),
                    $order
                );
            }

            $this->entityManager->remove($order);
        }

        $this->entityManager->flush();

        return count($expiredOrders);
    }

    private function notify(User $user, string $message, Order $order): void
    {
        $notification = new Notification();
        $notification->setUser($user);
        $notification->setTitle('Reservation expired ⌛');
        $notification->setMessage($message);
        $notification->setType('reservation_expired');
        $notification->setRelatedOrderId($order->getId());
        $this->entityManager->persist($notification);
    }
}
