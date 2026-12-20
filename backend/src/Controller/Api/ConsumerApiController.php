<?php

namespace App\Controller\Api;

use App\Entity\Consumer;
use App\Entity\Notification;
use App\Entity\Order;
use App\Entity\SaleRecord;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\CategoryRepository;
use App\Repository\ConsumerRepository;
use App\Repository\UserRepository;
use App\Util\InputValidator;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api', name: 'api_consumers_')]
final class ConsumerApiController extends AbstractController
{
    #[Route('/consumers', name: 'list', methods: ['GET'])]
    public function list(ConsumerRepository $consumerRepository): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $consumers = $consumerRepository->findAll();
        $data = array_map(function (Consumer $c) {
            $u = $c->getUser();
            return [
                'id' => $c->getId(),
                'firstName' => $c->getFirstName(),
                'lastName' => $c->getLastName(),
                'phoneNumber' => $c->getPhoneNumber(),
                'email' => $u?->getEmail(),
                'hasAccount' => $u !== null,
                'ordersCount' => count($c->getOrders()),
            ];
        }, $consumers);

        return new JsonResponse($data);
    }

    #[Route('/consumers/{id}', name: 'show', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function show(int $id, ConsumerRepository $consumerRepository): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $consumer = $consumerRepository->find($id);
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer not found'], Response::HTTP_NOT_FOUND);
        }

        $u = $consumer->getUser();

        $favBusinesses = [];
        foreach ($consumer->getFavoriteBusinesses() as $b) {
            $favBusinesses[] = [
                'id' => $b->getId(),
                'name' => $b->getName(),
                'city' => $b->getCity(),
            ];
        }

        $prefCategories = [];
        foreach ($consumer->getPreferredCategories() as $c) {
            $prefCategories[] = [
                'id' => $c->getId(),
                'name' => $c->getName(),
            ];
        }

        $orders = [];
        foreach ($consumer->getOrders() as $order) {
            $pkg = $order->getPackage();
            $orders[] = [
                'id' => $order->getId(),
                'packageId' => $pkg?->getId(),
                'packageName' => $pkg?->getName() ?? 'Unknown package',
                'businessName' => $pkg?->getBusiness()?->getName() ?? 'Unknown store',
                'price' => (float) ($pkg?->getPrice() ?? 0),
                'createdAt' => $order->getCreatedAt()?->format(\DateTimeInterface::ATOM),
                'fulfilledAt' => $order->getFulfilledAt()?->format(\DateTimeInterface::ATOM),
                'status' => $this->resolveOrderStatus($order),
            ];
        }

        return new JsonResponse([
            'id' => $consumer->getId(),
            'firstName' => $consumer->getFirstName(),
            'lastName' => $consumer->getLastName(),
            'phoneNumber' => $consumer->getPhoneNumber(),
            'email' => $u?->getEmail(),
            'hasAccount' => $u !== null,
            'favoriteBusinesses' => $favBusinesses,
            'preferredCategories' => $prefCategories,
            'orders' => $orders,
        ]);
    }

    #[Route('/consumers/{id}/create-account', name: 'create_account', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function createAccount(
        int $id,
        Request $request,
        ConsumerRepository $consumerRepository,
        UserRepository $userRepository,
        UserPasswordHasherInterface $passwordHasher,
        EntityManagerInterface $em
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $consumer = $consumerRepository->find($id);
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer not found'], Response::HTTP_NOT_FOUND);
        }

        if ($consumer->getUser()) {
            return new JsonResponse(['error' => 'This customer already has an account. Credentials cannot be modified.'], Response::HTTP_BAD_REQUEST);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (empty($email) || empty($password)) {
            return new JsonResponse(['error' => 'Email and password are required.'], Response::HTTP_BAD_REQUEST);
        }

        $accountError = InputValidator::first(
            InputValidator::email($email),
            InputValidator::password($password),
        );
        if ($accountError) {
            return new JsonResponse(['error' => $accountError], Response::HTTP_BAD_REQUEST);
        }

        if ($userRepository->findOneBy(['email' => $email])) {
            return new JsonResponse(['error' => 'An account with this email address already exists.'], Response::HTTP_CONFLICT);
        }

        $user = new User();
        $user->setEmail($email);
        $user->setRoles(['ROLE_CONSUMER']);
        $user->setPassword($passwordHasher->hashPassword($user, $password));
        $user->setConsumer($consumer);

        $em->persist($user);
        $em->flush();

        return new JsonResponse([
            'message' => 'The account has been created successfully for this customer!',
            'email' => $email,
        ], Response::HTTP_CREATED);
    }

    #[Route('/consumers/{id}', name: 'delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function delete(
        int $id,
        ConsumerRepository $consumerRepository,
        UserRepository $userRepository,
        EntityManagerInterface $em
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $consumer = $consumerRepository->find($id);
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer not found'], Response::HTTP_NOT_FOUND);
        }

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
                $em->persist(SaleRecord::fromOrder($order, 'cancelled'));

                $businessUser = $userRepository->findOneBy(['business' => $business]);
                if ($businessUser) {
                    $notification = new Notification();
                    $notification->setUser($businessUser);
                    $notification->setTitle('Reservation cancelled by an administrator ⚠️');
                    $notification->setMessage(sprintf(
                        'Reservation #%d for the package "%s" was cancelled because the customer account was deleted.',
                        $order->getId(),
                        $package->getName()
                    ));
                    $notification->setType('reservation_cancelled');
                    $notification->setRelatedOrderId($order->getId());
                    $em->persist($notification);
                }
            }
            $em->remove($order);
        }

        $user = $consumer->getUser();
        if ($user) {
            $em->remove($user);
        }
        $em->remove($consumer);
        $em->flush();

        return new JsonResponse(['message' => 'Consumer deleted successfully']);
    }

    #[Route('/consumer/profile', name: 'profile_show', methods: ['GET'])]
    public function getProfile(): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        $consumer = $user?->getConsumer();

        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer profile not found'], Response::HTTP_NOT_FOUND);
        }

        $favBusinesses = [];
        foreach ($consumer->getFavoriteBusinesses() as $b) {
            $favBusinesses[] = [
                'id' => $b->getId(),
                'name' => $b->getName(),
                'city' => $b->getCity(),
            ];
        }

        $prefCategories = [];
        foreach ($consumer->getPreferredCategories() as $c) {
            $prefCategories[] = [
                'id' => $c->getId(),
                'name' => $c->getName(),
            ];
        }

        return new JsonResponse([
            'id' => $consumer->getId(),
            'firstName' => $consumer->getFirstName(),
            'lastName' => $consumer->getLastName(),
            'phoneNumber' => $consumer->getPhoneNumber(),
            'email' => $user->getEmail(),
            'favoriteBusinesses' => $favBusinesses,
            'preferredCategories' => $prefCategories,
        ]);
    }

    #[Route('/consumer/profile', name: 'profile_update', methods: ['PUT'])]
    public function updateProfile(
        Request $request,
        EntityManagerInterface $em,
        BusinessRepository $businessRepository,
        CategoryRepository $categoryRepository
    ): JsonResponse {
        /** @var User|null $user */
        $user = $this->getUser();
        $consumer = $user?->getConsumer();

        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer profile not found'], Response::HTTP_NOT_FOUND);
        }

        $data = json_decode($request->getContent(), true) ?? [];

        $firstName = trim((string) ($data['firstName'] ?? ''));
        $lastName = trim((string) ($data['lastName'] ?? ''));
        $phoneNumber = trim((string) ($data['phoneNumber'] ?? ''));

        $validationError = InputValidator::first(
            $firstName !== '' ? InputValidator::text('First name', $firstName, 50) : null,
            $lastName !== '' ? InputValidator::text('Last name', $lastName, 50) : null,
            $phoneNumber !== '' ? InputValidator::phone($phoneNumber) : null,
        );
        if ($validationError) {
            return new JsonResponse(['error' => $validationError], Response::HTTP_BAD_REQUEST);
        }

        if ($firstName !== '') $consumer->setFirstName($firstName);
        if ($lastName !== '') $consumer->setLastName($lastName);
        if ($phoneNumber !== '') $consumer->setPhoneNumber($phoneNumber);

        if (isset($data['favoriteBusinessIds']) && is_array($data['favoriteBusinessIds'])) {
            $consumer->getFavoriteBusinesses()->clear();
            foreach ($data['favoriteBusinessIds'] as $bId) {
                $b = $businessRepository->find((int) $bId);
                if ($b) $consumer->getFavoriteBusinesses()->add($b);
            }
        }

        $catIds = $data['preferredCategoryIds'] ?? $data['preferredCategories'] ?? null;
        if (isset($catIds) && is_array($catIds)) {
            $consumer->getPreferredCategories()->clear();
            foreach ($catIds as $cId) {
                $c = $categoryRepository->find((int) $cId);
                if ($c) $consumer->getPreferredCategories()->add($c);
            }
        }

        $em->flush();

        return new JsonResponse(['message' => 'Profile updated successfully']);
    }

    #[Route('/consumer/favorites/{businessId}', name: 'toggle_favorite', methods: ['POST'], requirements: ['businessId' => '\d+'])]
    public function toggleFavorite(
        int $businessId,
        BusinessRepository $businessRepository,
        EntityManagerInterface $em
    ): JsonResponse {
        /** @var User|null $user */
        $user = $this->getUser();
        $consumer = $user?->getConsumer();
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer profile not found'], Response::HTTP_NOT_FOUND);
        }

        $business = $businessRepository->find($businessId);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        $isFav = $consumer->getFavoriteBusinesses()->contains($business);
        if ($isFav) {
            $consumer->getFavoriteBusinesses()->removeElement($business);
            $action = 'removed';
        } else {
            $consumer->getFavoriteBusinesses()->add($business);
            $action = 'added';
        }

        $em->flush();

        return new JsonResponse(['status' => $action]);
    }

    private function resolveOrderStatus(Order $order): string
    {
        if ($order->isFulfilled()) {
            return 'fulfilled';
        }

        $limit = $order->getCreatedAt()?->modify('+2 hours');

        return ($limit !== null && $limit > new \DateTimeImmutable()) ? 'ongoing' : 'expired';
    }
}

