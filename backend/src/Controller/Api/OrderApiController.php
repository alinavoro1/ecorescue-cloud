<?php

namespace App\Controller\Api;

use App\Dto\OrderSearchFilter;
use App\Entity\Order;
use App\Entity\SaleRecord;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\ConsumerRepository;
use App\Repository\OrderRepository;
use App\Repository\PackageRepository;
use App\Repository\UserRepository;
use App\Util\OpeningHours;
use App\Message\ReservationEventMessage;
use App\Service\ReservationExpiryService;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/orders', name: 'api_orders_')]
final class OrderApiController extends AbstractController
{
    public const MAX_ACTIVE_RESERVATIONS = 3;

    #[Route('', name: 'list', methods: ['GET'])]
    public function list(
        Request $request,
        OrderRepository $orderRepository,
        ReservationExpiryService $reservationExpiryService,
        BusinessRepository $businessRepository,
        ConsumerRepository $consumerRepository
    ): JsonResponse {
        // Safety net in case the scheduler worker is not running
        $reservationExpiryService->expireOverdueReservations();

        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Unauthorized'], Response::HTTP_UNAUTHORIZED);
        }

        $consumerContext = null;
        $businessContext = null;

        if ($this->isGranted('ROLE_ADMIN')) {
            // Admin sees all
        } elseif ($user->getConsumer()) {
            $consumerContext = $user->getConsumer();
        } elseif ($user->getBusiness()) {
            $businessContext = $user->getBusiness();
        }

        $filter = new OrderSearchFilter();
        $filter->packageName = $request->query->get('packageName');

        $bId = $request->query->get('businessId');
        if ($bId && $this->isGranted('ROLE_ADMIN')) {
            $filter->business = $businessRepository->find((int) $bId);
        }

        $cId = $request->query->get('consumerId');
        if ($cId && $this->isGranted('ROLE_ADMIN')) {
            $filter->consumer = $consumerRepository->find((int) $cId);
        }

        $orders = $orderRepository->findByFilter($filter, $consumerContext, $businessContext);

        $nowTimestamp = (new \DateTimeImmutable())->getTimestamp();
        $ongoing = [];
        $past = [];

        foreach ($orders as $order) {
            $limitTimestamp = $order->getPickupDeadline()?->getTimestamp() ?? 0;
            $serialized = $this->serializeOrder($order);

            if ($order->getFulfilledAt() !== null) {
                $past[] = $serialized;
            } elseif ($limitTimestamp > $nowTimestamp) {
                $ongoing[] = $serialized;
            }
        }

        return new JsonResponse([
            'ongoing' => $ongoing,
            'past' => $past,
            'total' => count($orders),
        ]);
    }

    #[Route('/{id}', name: 'show', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function show(int $id, OrderRepository $orderRepository): JsonResponse
    {
        $order = $orderRepository->find($id);
        if (!$order) {
            return new JsonResponse(['error' => 'Order not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isAdmin = $this->isGranted('ROLE_ADMIN');
        $isConsumerOwner = $user?->getConsumer() && $order->getConsumer() && $order->getConsumer()->getId() === $user->getConsumer()->getId();
        $isBusinessOwner = $user?->getBusiness() && $order->getPackage()?->getBusiness() && $order->getPackage()->getBusiness()->getId() === $user->getBusiness()->getId();

        if (!$isAdmin && !$isConsumerOwner && !$isBusinessOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        return new JsonResponse($this->serializeOrder($order));
    }

    #[Route('', name: 'create', methods: ['POST'])]
    public function create(
        Request $request,
        PackageRepository $packageRepository,
        OrderRepository $orderRepository,
        UserRepository $userRepository,
        EntityManagerInterface $entityManager,
        MessageBusInterface $bus
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_CONSUMER');

        /** @var User|null $user */
        $user = $this->getUser();
        $consumer = $user?->getConsumer();
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer profile not found'], Response::HTTP_BAD_REQUEST);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $packageId = (int) ($data['packageId'] ?? 0);

        if (!$packageId) {
            return new JsonResponse(['error' => 'Package ID is required'], Response::HTTP_BAD_REQUEST);
        }

        $package = $packageRepository->find($packageId);
        if (!$package) {
            return new JsonResponse(['error' => 'Package not found'], Response::HTTP_NOT_FOUND);
        }

        if ($package->getConsumerOrder() !== null) {
            return new JsonResponse(['error' => 'This package has already been ordered'], Response::HTTP_CONFLICT);
        }

        $business = $package->getBusiness();
        if ($business?->isScheduledForDeletion()) {
            return new JsonResponse(['error' => 'This store is leaving EcoRescue and no longer takes reservations.'], Response::HTTP_CONFLICT);
        }

        // The package must be picked up while the store is open: two hours, or until closing if that is sooner
        $now = new \DateTimeImmutable();
        $pickupDeadline = $business ? OpeningHours::pickupDeadline($business->getOpeningHours(), $now) : null;
        if ($business && $pickupDeadline === null) {
            $nextOpening = OpeningHours::nextOpening($business->getOpeningHours(), $now);
            $reason = $business->isOpenAt($now)
                ? sprintf('"%s" closes in a few minutes, so there is no time left to pick up a package.', $business->getName())
                : sprintf('"%s" is closed right now.', $business->getName());

            return new JsonResponse([
                'error' => $reason . ($nextOpening ? ' You can reserve again ' . OpeningHours::describeMoment($nextOpening, $now) . '.' : ''),
            ], Response::HTTP_CONFLICT);
        }

        // One customer cannot block many packages at once
        if ($orderRepository->countActiveReservations($consumer) >= self::MAX_ACTIVE_RESERVATIONS) {
            return new JsonResponse(['error' => sprintf(
                'You can have at most %d active reservations. Pick up or cancel one of them first.',
                self::MAX_ACTIVE_RESERVATIONS
            )], Response::HTTP_CONFLICT);
        }

        $threshold = new \DateTimeImmutable('-24 hours');
        if ($package->getCreatedAt() !== null && $package->getCreatedAt() < $threshold) {
            return new JsonResponse(['error' => 'This package is expired'], Response::HTTP_BAD_REQUEST);
        }

        $order = new Order();
        $order->setCreatedAt($now);
        if ($pickupDeadline !== null) {
            $order->setPickupDeadline($pickupDeadline);
        }
        $order->setPackage($package);
        $order->setConsumer($consumer);

        $entityManager->persist($order);
        try {
            $entityManager->flush();
        } catch (UniqueConstraintViolationException) {
            // Another customer reserved the same package at the same moment (unique package_id on orders)
            return new JsonResponse(['error' => 'This package has already been ordered'], Response::HTTP_CONFLICT);
        }

        // Notifications and emails are handled asynchronously by the worker
        $businessUser = $userRepository->findOneBy(['business' => $package->getBusiness()]);
        $bus->dispatch(ReservationEventMessage::fromOrder($order, ReservationEventMessage::CREATED, $businessUser?->getId()));

        return new JsonResponse($this->serializeOrder($order), Response::HTTP_CREATED);
    }

    #[Route('/{id}/cancel', name: 'cancel', methods: ['POST', 'DELETE'], requirements: ['id' => '\d+'])]
    public function cancel(
        int $id,
        OrderRepository $orderRepository,
        UserRepository $userRepository,
        EntityManagerInterface $entityManager,
        MessageBusInterface $bus
    ): JsonResponse {
        $order = $orderRepository->find($id);
        if (!$order) {
            return new JsonResponse(['error' => 'Order not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isAdmin = $this->isGranted('ROLE_ADMIN');
        $isConsumerOwner = $user?->getConsumer() && $order->getConsumer() && $order->getConsumer()->getId() === $user->getConsumer()->getId();
        $isBusinessOwner = $user?->getBusiness() && $order->getPackage()?->getBusiness() && $order->getPackage()->getBusiness()->getId() === $user->getBusiness()->getId();

        if (!$isAdmin && !$isConsumerOwner && !$isBusinessOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        if ($order->isFulfilled()) {
            return new JsonResponse(['error' => 'A fulfilled order can no longer be cancelled.'], Response::HTTP_CONFLICT);
        }

        $package = $order->getPackage();
        $business = $package?->getBusiness();

        if ($package && $business) {
            $entityManager->persist(SaleRecord::fromOrder($order, 'cancelled'));
        }

        // Snapshot for the notifications before the order row is deleted
        $businessUser = $business ? $userRepository->findOneBy(['business' => $business]) : null;
        $cancelledBy = match (true) {
            $isConsumerOwner => ReservationEventMessage::BY_CUSTOMER,
            $isBusinessOwner => ReservationEventMessage::BY_BUSINESS,
            default => ReservationEventMessage::BY_ADMIN,
        };
        $event = ReservationEventMessage::fromOrder($order, ReservationEventMessage::CANCELLED, $businessUser?->getId(), $cancelledBy);

        $package?->releaseOrder();
        $entityManager->remove($order);
        $entityManager->flush();

        $bus->dispatch($event);

        return new JsonResponse(['message' => 'Order cancelled successfully']);
    }

    #[Route('/{id}/fulfill', name: 'fulfill', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function fulfill(
        int $id,
        OrderRepository $orderRepository,
        EntityManagerInterface $entityManager,
        MessageBusInterface $bus
    ): JsonResponse {
        $order = $orderRepository->find($id);
        if (!$order) {
            return new JsonResponse(['error' => 'Order not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isAdmin = $this->isGranted('ROLE_ADMIN');
        $isBusinessOwner = $user?->getBusiness() && $order->getPackage()?->getBusiness() && $order->getPackage()->getBusiness()->getId() === $user->getBusiness()->getId();

        if (!$isAdmin && !$isBusinessOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        if ($order->isFulfilled()) {
            return new JsonResponse(['error' => 'Order is already fulfilled'], Response::HTTP_CONFLICT);
        }

        // Same rule as the order lists and the dashboard: after the pickup deadline the reservation is expired
        if ($order->isPickupOverdue()) {
            return new JsonResponse(['error' => 'The pickup window for this order has expired.'], Response::HTTP_CONFLICT);
        }

        $order->setFulfilledAt(new \DateTimeImmutable());
        $entityManager->persist(SaleRecord::fromOrder($order, 'fulfilled'));

        $entityManager->flush();

        // The customer is notified asynchronously by the worker
        $bus->dispatch(ReservationEventMessage::fromOrder($order, ReservationEventMessage::FULFILLED, null));

        return new JsonResponse($this->serializeOrder($order));
    }

    private function serializeOrder(Order $order): array
    {
        $package = $order->getPackage();
        $business = $package?->getBusiness();
        $consumer = $order->getConsumer();

        $createdAt = $order->getCreatedAt();
        $limitTime = $order->getPickupDeadline();

        return [
            'id' => $order->getId(),
            'createdAt' => $createdAt?->format(\DateTimeInterface::ATOM),
            'fulfilledAt' => $order->getFulfilledAt()?->format(\DateTimeInterface::ATOM),
            'limitTime' => $limitTime?->format(\DateTimeInterface::ATOM),
            'isFulfilled' => $order->isFulfilled(),
            'package' => $package ? [
                'id' => $package->getId(),
                'name' => $package->getName(),
                'price' => $package->getPrice(),
                'photo' => $package->getPhoto(),
                'category' => $package->getCategory()?->getName(),
                'business' => $business ? [
                    'id' => $business->getId(),
                    'name' => $business->getName(),
                    'city' => $business->getCity(),
                    'street' => $business->getStreet(),
                    'houseNumber' => $business->getHouseNumber(),
                    'phoneNumber' => $business->getPhoneNumber(),
                ] : null,
            ] : null,
            'consumer' => $consumer ? [
                'id' => $consumer->getId(),
                'firstName' => $consumer->getFirstName(),
                'lastName' => $consumer->getLastName(),
                'phoneNumber' => $consumer->getPhoneNumber(),
            ] : null,
        ];
    }
}

