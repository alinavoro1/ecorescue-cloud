<?php

namespace App\Controller\Api;

use App\Entity\Consumer;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\CategoryRepository;
use App\Repository\ConsumerRepository;
use App\Repository\UserRepository;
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
                'quantity' => $order->getQuantity(),
                'totalPrice' => (float) $order->getTotalPrice(),
                'status' => $order->getStatus(),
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
            return new JsonResponse(['error' => 'Acest utilizator are deja un cont asociat. Credențialele nu mai pot fi modificate.'], Response::HTTP_BAD_REQUEST);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (empty($email) || empty($password)) {
            return new JsonResponse(['error' => 'Emailul și parola sunt obligatorii.'], Response::HTTP_BAD_REQUEST);
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return new JsonResponse(['error' => 'Adresa de email este invalidă.'], Response::HTTP_BAD_REQUEST);
        }

        if ($userRepository->findOneBy(['email' => $email])) {
            return new JsonResponse(['error' => 'Un cont cu această adresă de email există deja.'], Response::HTTP_CONFLICT);
        }

        if (strlen($password) < 6) {
            return new JsonResponse(['error' => 'Parola trebuie să aibă cel puțin 6 caractere.'], Response::HTTP_BAD_REQUEST);
        }

        $user = new User();
        $user->setEmail($email);
        $user->setRoles(['ROLE_CONSUMER']);
        $user->setPassword($passwordHasher->hashPassword($user, $password));
        $user->setConsumer($consumer);

        $em->persist($user);
        $em->flush();

        return new JsonResponse([
            'message' => 'Contul a fost creat cu succes pentru acest utilizator!',
            'email' => $email,
        ], Response::HTTP_CREATED);
    }

    #[Route('/consumers/{id}', name: 'delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function delete(
        int $id,
        ConsumerRepository $consumerRepository,
        EntityManagerInterface $em
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $consumer = $consumerRepository->find($id);
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer not found'], Response::HTTP_NOT_FOUND);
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

        if (!empty($data['firstName'])) $consumer->setFirstName($data['firstName']);
        if (!empty($data['lastName'])) $consumer->setLastName($data['lastName']);
        if (!empty($data['phoneNumber'])) $consumer->setPhoneNumber($data['phoneNumber']);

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
}

