<?php

namespace App\Service;

use App\Entity\ApiToken;
use App\Entity\Business;
use App\Entity\Consumer;
use App\Entity\SaleRecord;
use App\Entity\User;
use App\Message\ReservationEventMessage;
use App\Repository\UserRepository;
use App\Storage\PhotoStorageInterface;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Messenger\MessageBusInterface;

/**
 * Deletes customer and business accounts without leaving anyone in the dark: active reservations
 * are cancelled like normal cancellations (history row + notification to the other side), the sales
 * history stays in the statistics, and package photos are removed from the storage.
 */
final class AccountDeletionService
{
    public function __construct(
        private readonly EntityManagerInterface $entityManager,
        private readonly UserRepository $userRepository,
        private readonly MessageBusInterface $bus,
        private readonly PhotoStorageInterface $photoStorage,
    ) {
    }

    /**
     * @param string $cancelledBy ReservationEventMessage::BY_ACCOUNT_DELETION (admin) or BY_CUSTOMER_ACCOUNT_DELETION (the customer)
     */
    public function deleteConsumer(Consumer $consumer, string $cancelledBy = ReservationEventMessage::BY_ACCOUNT_DELETION): void
    {
        $events = [];
        foreach ($consumer->getOrders()->toArray() as $order) {
            if ($order->isFulfilled()) {
                // Keep picked-up orders (the package must not become available again); only unlink the customer
                $order->setConsumer(null);
                continue;
            }

            // Active reservation: cancel it like a normal cancellation so the package is free again
            $package = $order->getPackage();
            $business = $package?->getBusiness();
            if ($package && $business) {
                // The customer is being deleted, so the history row is not linked to them
                $this->entityManager->persist(SaleRecord::fromOrder($order, 'cancelled')->setConsumer(null));
                $businessUser = $this->userRepository->findOneBy(['business' => $business]);
                // (the customer account is deleted, so only the business gets notified)
                $events[] = ReservationEventMessage::fromOrder($order, ReservationEventMessage::CANCELLED, $businessUser?->getId(), $cancelledBy);
            }
            $package?->releaseOrder();
            $this->entityManager->remove($order);
        }

        $user = $consumer->getUser();
        if ($user) {
            $this->removeSessions($user);
            $this->entityManager->remove($user);
        }
        $this->entityManager->remove($consumer);
        $this->entityManager->flush();

        foreach ($events as $event) {
            $this->bus->dispatch($event);
        }
    }

    /**
     * Deletes the business, its packages and its login. Returns how many reservations had to be cancelled.
     */
    public function deleteBusiness(Business $business): int
    {
        $events = [];
        $photos = [];
        foreach ($business->getPackages()->toArray() as $package) {
            $order = $package->getConsumerOrder();
            if ($order !== null && !$order->isFulfilled()) {
                // The business is being deleted, so the history row is not linked to it
                $this->entityManager->persist(SaleRecord::fromOrder($order, 'cancelled')->setBusiness(null));
                // (the business account is deleted, so only the customer gets notified)
                $events[] = ReservationEventMessage::fromOrder($order, ReservationEventMessage::CANCELLED, null, ReservationEventMessage::BY_BUSINESS_DELETION);
            }
            if ($package->getPhoto()) {
                $photos[] = $package->getPhoto();
            }
        }

        // Packages, their orders and the business login are removed with it; sale records keep the history
        if ($business->getUser()) {
            $this->removeSessions($business->getUser());
        }
        $this->entityManager->remove($business);
        $this->entityManager->flush();

        foreach ($photos as $photo) {
            $this->photoStorage->delete($photo);
        }
        foreach ($events as $event) {
            $this->bus->dispatch($event);
        }

        return count($events);
    }

    /**
     * Removes the user's login sessions through the entity manager, so a session that is loaded
     * (the one making the request) does not point to a deleted user afterwards.
     */
    private function removeSessions(User $user): void
    {
        foreach ($this->entityManager->getRepository(ApiToken::class)->findBy(['user' => $user]) as $token) {
            $this->entityManager->remove($token);
        }
    }
}
