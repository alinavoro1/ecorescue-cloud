<?php

namespace App\Controller\Api;

use App\Dto\OrderSearchFilter;
use App\Entity\Notification;
use App\Entity\Order;
use App\Entity\SaleRecord;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\ConsumerRepository;
use App\Repository\OrderRepository;
use App\Repository\PackageRepository;
use App\Repository\UserRepository;
use App\Service\EcoMailer;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;

#[Route('/api/orders', name: 'api_orders_')]
final class OrderApiController extends AbstractController
{
    #[Route('', name: 'list', methods: ['GET'])]
    public function list(
        Request $request,
        OrderRepository $orderRepository,
        BusinessRepository $businessRepository,
        ConsumerRepository $consumerRepository
    ): JsonResponse {
        $orderRepository->deleteExpiredOrders();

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
            $limitTimestamp = $order->getCreatedAt()?->modify('+2 hours')->getTimestamp() ?? 0;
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
        UserRepository $userRepository,
        EntityManagerInterface $entityManager,
        EcoMailer $ecoMailer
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

        $threshold = new \DateTimeImmutable('-24 hours');
        if ($package->getCreatedAt() !== null && $package->getCreatedAt() < $threshold) {
            return new JsonResponse(['error' => 'This package is expired'], Response::HTTP_BAD_REQUEST);
        }

        $order = new Order();
        $order->setCreatedAt(new \DateTimeImmutable());
        $order->setPackage($package);
        $order->setConsumer($consumer);

        $entityManager->persist($order);
        $entityManager->flush();

        $business = $package->getBusiness();
        $businessUser = $business ? $userRepository->findOneBy(['business' => $business]) : null;
        $limitTime = $order->getCreatedAt()->modify('+2 hours')->format('H:i');

        // 1. In-App Notification for Client
        $clientUser = $consumer->getUser();
        if ($clientUser) {
            $notifClient = new Notification();
            $notifClient->setUser($clientUser);
            $notifClient->setTitle('Rezervare confirmată! 🎉');
            $notifClient->setMessage(sprintf(
                'Ai rezervat cu succes pachetul "%s" de la "%s" pentru %s lei. Ridică-l până la ora %s!',
                $package->getName(),
                $business ? $business->getName() : 'Magazin',
                number_format($package->getPrice(), 2),
                $limitTime
            ));
            $notifClient->setType('reservation_created');
            $notifClient->setRelatedOrderId($order->getId());
            $notifClient->setRelatedPackageId($package->getId());
            $entityManager->persist($notifClient);
        }

        // 2. In-App Notification for Business
        if ($businessUser) {
            $notifBiz = new Notification();
            $notifBiz->setUser($businessUser);
            $notifBiz->setTitle('Rezervare nouă primită! 📦');
            $notifBiz->setMessage(sprintf(
                'Clientul %s %s a rezervat pachetul "%s" (Comandă #%d, %s lei). Termen de ridicare: %s.',
                $consumer->getFirstName(),
                $consumer->getLastName(),
                $package->getName(),
                $order->getId(),
                number_format($package->getPrice(), 2),
                $limitTime
            ));
            $notifBiz->setType('business_new_order');
            $notifBiz->setRelatedOrderId($order->getId());
            $notifBiz->setRelatedPackageId($package->getId());
            $entityManager->persist($notifBiz);
        }

        $entityManager->flush();

        // Send confirmation email to consumer
        if ($clientUser && $clientUser->getEmail()) {
            $ecoMailer->sendOrderCreatedConsumerEmail(
                $clientUser->getEmail(),
                $consumer->getFirstName() ?? 'Client',
                $order,
                $limitTime
            );
        }

        // Send notification email to business
        if ($businessUser && $businessUser->getEmail()) {
            $ecoMailer->sendOrderCreatedBusinessEmail(
                $businessUser->getEmail(),
                $business?->getName() ?? 'Magazin',
                trim(($consumer->getFirstName() ?? '') . ' ' . ($consumer->getLastName() ?? '')),
                $order,
                $limitTime
            );
        }

        return new JsonResponse($this->serializeOrder($order), Response::HTTP_CREATED);
    }

    #[Route('/{id}/cancel', name: 'cancel', methods: ['POST', 'DELETE'], requirements: ['id' => '\d+'])]
    public function cancel(
        int $id,
        OrderRepository $orderRepository,
        UserRepository $userRepository,
        EntityManagerInterface $entityManager,
        EcoMailer $ecoMailer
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

        $package = $order->getPackage();
        $business = $package?->getBusiness();

        if ($package && $business) {
            $record = new SaleRecord();
            $record->setBusiness($business);
            $record->setPackageName($package->getName());
            $record->setPackagePrice($package->getPrice());
            $record->setCategoryName($package->getCategory()?->getName());
            $record->setOrderedAt($order->getCreatedAt());
            $record->setFulfilledAt(new \DateTimeImmutable());
            $record->setStatus('cancelled');
            $entityManager->persist($record);
        }

        // 1. Notification for Client
        $clientUser = $order->getConsumer()?->getUser();
        if ($clientUser) {
            $notif = new Notification();
            $notif->setUser($clientUser);
            $notif->setTitle('Rezervare anulată ⚠️');
            $notif->setMessage(sprintf(
                'Rezervarea ta pentru pachetul "%s" de la "%s" a fost anulată.',
                $package ? $package->getName() : 'Pachet',
                $business ? $business->getName() : 'Magazin'
            ));
            $notif->setType('reservation_cancelled');
            $notif->setRelatedOrderId($order->getId());
            $entityManager->persist($notif);
        }

        // 2. Notification for Business (if cancelled by consumer or admin)
        $businessUser = $business ? $userRepository->findOneBy(['business' => $business]) : null;
        if ($businessUser && (!$user || $user->getId() !== $businessUser->getId())) {
            $notifBiz = new Notification();
            $notifBiz->setUser($businessUser);
            $notifBiz->setTitle('Rezervare anulată de client ⚠️');
            $notifBiz->setMessage(sprintf(
                'Rezervarea #%d pentru pachetul "%s" a fost anulată.',
                $order->getId(),
                $package ? $package->getName() : 'Pachet'
            ));
            $notifBiz->setType('reservation_cancelled');
            $notifBiz->setRelatedOrderId($order->getId());
            $entityManager->persist($notifBiz);
        }

        $orderId = $order->getId();
        $packageName = $package?->getName() ?? 'Pachet';
        $storeName = $business?->getName() ?? 'Magazin';
        $consumerFirstName = $order->getConsumer()?->getFirstName() ?? 'Client';

        $entityManager->remove($order);
        $entityManager->flush();

        // Email to consumer
        if ($clientUser && $clientUser->getEmail()) {
            $ecoMailer->sendOrderCancelledEmail(
                $clientUser->getEmail(),
                $consumerFirstName,
                $orderId,
                $packageName,
                $storeName,
                false
            );
        }

        // Email to business (if cancelled by consumer or admin)
        if ($businessUser && $businessUser->getEmail() && (!$user || $user->getId() !== $businessUser->getId())) {
            $ecoMailer->sendOrderCancelledEmail(
                $businessUser->getEmail(),
                $storeName,
                $orderId,
                $packageName,
                $storeName,
                true
            );
        }

        return new JsonResponse(['message' => 'Order cancelled successfully']);
    }

    #[Route('/{id}/fulfill', name: 'fulfill', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function fulfill(
        int $id,
        OrderRepository $orderRepository,
        EntityManagerInterface $entityManager,
        EcoMailer $ecoMailer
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

        $package = $order->getPackage();
        $record = new SaleRecord();
        $record->setBusiness($package->getBusiness());
        $record->setPackageName($package->getName());
        $record->setPackagePrice($package->getPrice());
        $record->setCategoryName($package->getCategory()?->getName());
        $record->setOrderedAt($order->getCreatedAt());
        $record->setFulfilledAt(new \DateTimeImmutable());
        $record->setStatus('fulfilled');

        $entityManager->persist($record);
        $order->setFulfilledAt(new \DateTimeImmutable());

        // In-App Notification for Client
        $consumerUser = $order->getConsumer()?->getUser();
        if ($consumerUser) {
            $notif = new Notification();
            $notif->setUser($consumerUser);
            $notif->setTitle('Comandă finalizată cu succes! 🌿');
            $notif->setMessage(sprintf(
                'Ai ridicat pachetul "%s" de la "%s". Îți mulțumim că ajuți la reducerea risipei alimentare!',
                $package->getName(),
                $package->getBusiness()?->getName() ?? 'Magazin'
            ));
            $notif->setType('order_fulfilled');
            $notif->setRelatedOrderId($order->getId());
            $entityManager->persist($notif);
        }

        $entityManager->flush();

        // Send confirmation email to customer
        if ($consumerUser && $consumerUser->getEmail()) {
            $ecoMailer->sendOrderFulfilledEmail(
                $consumerUser->getEmail(),
                $order->getConsumer()?->getFirstName() ?? 'Client',
                $order
            );
        }

        return new JsonResponse($this->serializeOrder($order));
    }

    private function serializeOrder(Order $order): array
    {
        $package = $order->getPackage();
        $business = $package?->getBusiness();
        $consumer = $order->getConsumer();

        $createdAt = $order->getCreatedAt();
        $limitTime = $createdAt ? $createdAt->modify('+2 hours') : null;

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

