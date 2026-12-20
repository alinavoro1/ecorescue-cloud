<?php

namespace App\MessageHandler;

use App\Entity\Notification;
use App\Entity\User;
use App\Message\ReservationEventMessage as Event;
use App\Repository\UserRepository;
use App\Service\EcoMailer;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

/**
 * Runs in the worker (php bin/console messenger:consume async): turns a reservation event
 * into in-app notifications and emails for the customer and the business.
 */
#[AsMessageHandler]
final class ReservationEventHandler
{
    public function __construct(
        private readonly UserRepository $userRepository,
        private readonly EntityManagerInterface $entityManager,
        private readonly EcoMailer $ecoMailer,
    ) {
    }

    public function __invoke(Event $event): void
    {
        $customer = $event->customerUserId ? $this->userRepository->find($event->customerUserId) : null;
        $business = $event->businessUserId ? $this->userRepository->find($event->businessUserId) : null;

        match ($event->event) {
            Event::CREATED => $this->created($event, $customer, $business),
            Event::CANCELLED => $this->cancelled($event, $customer, $business),
            Event::FULFILLED => $this->fulfilled($event, $customer),
            Event::EXPIRED => $this->expired($event, $customer, $business),
            default => null,
        };

        $this->entityManager->flush();
    }

    private function created(Event $event, ?User $customer, ?User $business): void
    {
        if ($customer) {
            $this->notify($customer, $event, 'reservation_created', 'Reservation confirmed! 🎉', sprintf(
                'You have reserved the package "%s" from "%s" for %s lei. Pick it up by %s!',
                $event->packageName,
                $event->businessName,
                number_format($event->price, 2),
                $event->pickupDeadline
            ), true);
            $this->ecoMailer->sendOrderCreatedConsumerEmail($customer->getEmail(), $event);
        }

        if ($business) {
            $this->notify($business, $event, 'business_new_order', 'New reservation received! 📦', sprintf(
                'Customer %s reserved the package "%s" (Order #%d, %s lei). Pickup deadline: %s.',
                $event->customerFullName,
                $event->packageName,
                $event->orderId,
                number_format($event->price, 2),
                $event->pickupDeadline
            ), true);
            $this->ecoMailer->sendOrderCreatedBusinessEmail($business->getEmail(), $event);
        }
    }

    private function cancelled(Event $event, ?User $customer, ?User $business): void
    {
        if ($customer) {
            $this->notify($customer, $event, 'reservation_cancelled', 'Reservation cancelled ⚠️', sprintf(
                $event->cancelledBy === Event::BY_BUSINESS_DELETION
                    ? 'Your reservation for the package "%s" was cancelled because "%s" is no longer on EcoRescue.'
                    : 'Your reservation for the package "%s" from "%s" has been cancelled.',
                $event->packageName,
                $event->businessName
            ));
            $this->ecoMailer->sendOrderCancelledEmail(
                $customer->getEmail(),
                $event->customerFirstName,
                $event->orderId,
                $event->packageName,
                $event->businessName,
                false
            );
        }

        // The business is told unless it cancelled the reservation itself
        if ($business && $event->cancelledBy !== Event::BY_BUSINESS) {
            [$title, $message] = match ($event->cancelledBy) {
                Event::BY_ADMIN => [
                    'Reservation cancelled by an administrator ⚠️',
                    sprintf('Reservation #%d for the package "%s" has been cancelled.', $event->orderId, $event->packageName),
                ],
                Event::BY_ACCOUNT_DELETION => [
                    'Reservation cancelled by an administrator ⚠️',
                    sprintf('Reservation #%d for the package "%s" was cancelled because the customer account was deleted.', $event->orderId, $event->packageName),
                ],
                Event::BY_CUSTOMER_ACCOUNT_DELETION => [
                    'Reservation cancelled ⚠️',
                    sprintf('Reservation #%d for the package "%s" was cancelled because the customer deleted their account.', $event->orderId, $event->packageName),
                ],
                default => [
                    'Reservation cancelled by the customer ⚠️',
                    sprintf('Reservation #%d for the package "%s" has been cancelled.', $event->orderId, $event->packageName),
                ],
            };
            $this->notify($business, $event, 'reservation_cancelled', $title, $message);
            $this->ecoMailer->sendOrderCancelledEmail(
                $business->getEmail(),
                $event->businessName,
                $event->orderId,
                $event->packageName,
                $event->businessName,
                true
            );
        }
    }

    private function fulfilled(Event $event, ?User $customer): void
    {
        if (!$customer) {
            return;
        }

        $this->notify($customer, $event, 'order_fulfilled', 'Order completed! 🌿', sprintf(
            'You picked up the package "%s" from "%s". Thank you for helping reduce food waste!',
            $event->packageName,
            $event->businessName
        ));
        $this->ecoMailer->sendOrderFulfilledEmail($customer->getEmail(), $event);
    }

    private function expired(Event $event, ?User $customer, ?User $business): void
    {
        if ($customer) {
            $this->notify($customer, $event, 'reservation_expired', 'Reservation expired ⌛', sprintf(
                'Your reservation for the package "%s" from "%s" expired because it was not picked up by %s.',
                $event->packageName,
                $event->businessName,
                $event->pickupDeadline
            ));
        }

        if ($business) {
            $this->notify($business, $event, 'reservation_expired', 'Reservation expired ⌛', sprintf(
                'Reservation #%d for the package "%s" was not picked up in time. The package is available again while it is still valid.',
                $event->orderId,
                $event->packageName
            ));
        }
    }

    private function notify(User $user, Event $event, string $type, string $title, string $message, bool $withPackage = false): void
    {
        $notification = new Notification();
        $notification->setUser($user);
        $notification->setTitle($title);
        $notification->setMessage($message);
        $notification->setType($type);
        $notification->setRelatedOrderId($event->orderId);
        if ($withPackage && $event->packageId !== null) {
            $notification->setRelatedPackageId($event->packageId);
        }
        $this->entityManager->persist($notification);
    }
}
