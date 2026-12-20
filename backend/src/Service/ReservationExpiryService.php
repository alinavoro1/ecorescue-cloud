<?php

namespace App\Service;

use App\Entity\Order;
use App\Entity\SaleRecord;
use App\Message\ReservationEventMessage;
use App\Repository\OrderRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Messenger\MessageBusInterface;

/**
 * Cancels reservations that were not picked up within the 2h pickup window,
 * keeps them in the sale history and asks the worker to notify the customer and the business.
 */
final class ReservationExpiryService
{
    public function __construct(
        private readonly OrderRepository $orderRepository,
        private readonly UserRepository $userRepository,
        private readonly EntityManagerInterface $entityManager,
        private readonly MessageBusInterface $bus,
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

        $events = [];
        foreach ($expiredOrders as $order) {
            $package = $order->getPackage();
            $business = $package?->getBusiness();

            if ($package && $business) {
                $this->entityManager->persist(SaleRecord::fromOrder($order, 'cancelled'));
            }

            $businessUser = $business ? $this->userRepository->findOneBy(['business' => $business]) : null;
            $events[] = ReservationEventMessage::fromOrder($order, ReservationEventMessage::EXPIRED, $businessUser?->getId());

            $package?->releaseOrder();
            $this->entityManager->remove($order);
        }

        $this->entityManager->flush();

        foreach ($events as $event) {
            $this->bus->dispatch($event);
        }

        return count($expiredOrders);
    }
}
