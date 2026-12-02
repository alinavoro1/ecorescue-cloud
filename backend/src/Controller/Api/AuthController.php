<?php

namespace App\Controller\Api;

use App\Entity\Consumer;
use App\Entity\User;
use App\Repository\UserRepository;
use App\Service\EcoMailer;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/auth', name: 'api_auth_')]
final class AuthController extends AbstractController
{
    #[Route('/login', name: 'login', methods: ['POST'])]
    public function login(
        Request $request,
        UserRepository $userRepository,
        UserPasswordHasherInterface $passwordHasher,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        $data = json_decode($request->getContent(), true) ?? [];
        $email = $data['email'] ?? '';
        $password = $data['password'] ?? '';

        if (empty($email) || empty($password)) {
            return new JsonResponse(['error' => 'Email and password are required'], Response::HTTP_BAD_REQUEST);
        }

        $user = $userRepository->findOneBy(['email' => $email]);
        if (!$user || !$passwordHasher->isPasswordValid($user, $password)) {
            return new JsonResponse(['error' => 'Invalid email or password'], Response::HTTP_UNAUTHORIZED);
        }

        $token = bin2hex(random_bytes(32));
        $user->setApiToken($token);
        $entityManager->flush();

        return new JsonResponse([
            'token' => $token,
            'user' => $this->serializeUser($user),
        ]);
    }

    #[Route('/register', name: 'register', methods: ['POST'])]
    public function register(
        Request $request,
        UserRepository $userRepository,
        UserPasswordHasherInterface $passwordHasher,
        EntityManagerInterface $entityManager,
        EcoMailer $ecoMailer
    ): JsonResponse {
        $data = json_decode($request->getContent(), true) ?? [];

        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';
        $firstName = trim($data['firstName'] ?? '');
        $lastName = trim($data['lastName'] ?? '');
        $phoneNumber = trim($data['phoneNumber'] ?? '');

        if (!$email || !$password || !$firstName || !$lastName || !$phoneNumber) {
            return new JsonResponse(['error' => 'All fields are required'], Response::HTTP_BAD_REQUEST);
        }

        if ($userRepository->findOneBy(['email' => $email])) {
            return new JsonResponse(['error' => 'An account with this email already exists'], Response::HTTP_CONFLICT);
        }

        $consumer = new Consumer();
        $consumer->setFirstName($firstName);
        $consumer->setLastName($lastName);
        $consumer->setPhoneNumber($phoneNumber);

        $user = new User();
        $user->setEmail($email);
        $user->setRoles(['ROLE_CONSUMER']);
        $user->setPassword($passwordHasher->hashPassword($user, $password));
        $user->setConsumer($consumer);

        $token = bin2hex(random_bytes(32));
        $user->setApiToken($token);

        $entityManager->persist($consumer);
        $entityManager->persist($user);
        $entityManager->flush();

        $ecoMailer->sendWelcomeEmail($user->getEmail(), $firstName);

        return new JsonResponse([
            'message' => 'Registration successful',
            'token' => $token,
            'user' => $this->serializeUser($user),
        ], Response::HTTP_CREATED);
    }

    #[Route('/me', name: 'me', methods: ['GET'])]
    public function me(): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Not authenticated'], Response::HTTP_UNAUTHORIZED);
        }

        return new JsonResponse([
            'user' => $this->serializeUser($user),
        ]);
    }

    #[Route('/profile', name: 'profile_get', methods: ['GET'])]
    public function getProfile(): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Not authenticated'], Response::HTTP_UNAUTHORIZED);
        }

        return new JsonResponse([
            'user' => $this->serializeUser($user),
        ]);
    }

    #[Route('/profile', name: 'profile_update', methods: ['PUT'])]
    public function updateProfile(
        Request $request,
        UserRepository $userRepository,
        UserPasswordHasherInterface $passwordHasher,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Not authenticated'], Response::HTTP_UNAUTHORIZED);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $currentPassword = $data['currentPassword'] ?? '';
        $newEmail = trim($data['email'] ?? '');
        $newPassword = $data['newPassword'] ?? '';

        $emailChanged = $newEmail && strtolower($newEmail) !== strtolower($user->getEmail());
        $passwordChanged = !empty($newPassword);

        // Require current password when altering email or password
        if ($emailChanged || $passwordChanged) {
            if (empty($currentPassword)) {
                return new JsonResponse(['error' => 'Parola curentă este obligatorie pentru a modifica emailul sau parola.'], Response::HTTP_BAD_REQUEST);
            }
            if (!$passwordHasher->isPasswordValid($user, $currentPassword)) {
                return new JsonResponse(['error' => 'Parola curentă introdusă este incorectă.'], Response::HTTP_BAD_REQUEST);
            }
        }

        if ($emailChanged) {
            if (!filter_var($newEmail, FILTER_VALIDATE_EMAIL)) {
                return new JsonResponse(['error' => 'Formatul adresei de email este invalid.'], Response::HTTP_BAD_REQUEST);
            }
            $existing = $userRepository->findOneBy(['email' => $newEmail]);
            if ($existing && $existing->getId() !== $user->getId()) {
                return new JsonResponse(['error' => 'Un alt cont folosește deja această adresă de email.'], Response::HTTP_CONFLICT);
            }
            $user->setEmail($newEmail);
        }

        if ($passwordChanged) {
            if (strlen($newPassword) < 6) {
                return new JsonResponse(['error' => 'Noua parolă trebuie să aibă cel puțin 6 caractere.'], Response::HTTP_BAD_REQUEST);
            }
            $user->setPassword($passwordHasher->hashPassword($user, $newPassword));
        }

        // Allow consumer attributes update if applicable
        $consumer = $user->getConsumer();
        if ($consumer) {
            if (isset($data['firstName']) && trim($data['firstName']) !== '') {
                $consumer->setFirstName(trim($data['firstName']));
            }
            if (isset($data['lastName']) && trim($data['lastName']) !== '') {
                $consumer->setLastName(trim($data['lastName']));
            }
            if (isset($data['phoneNumber']) && trim($data['phoneNumber']) !== '') {
                $consumer->setPhoneNumber(trim($data['phoneNumber']));
            }
        }

        $entityManager->flush();

        return new JsonResponse([
            'message' => 'Profilul a fost actualizat cu succes!',
            'user' => $this->serializeUser($user),
        ]);
    }

    #[Route('/logout', name: 'logout', methods: ['POST'])]
    public function logout(EntityManagerInterface $entityManager): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if ($user) {
            $user->setApiToken(null);
            $entityManager->flush();
        }

        return new JsonResponse(['message' => 'Logged out successfully']);
    }

    private function serializeUser(User $user): array
    {
        $consumer = $user->getConsumer();
        $business = $user->getBusiness();

        $name = $user->getEmail();
        if ($consumer) {
            $name = $consumer->getFirstName() . ' ' . $consumer->getLastName();
        } elseif ($business) {
            $name = $business->getName();
        }

        return [
            'id' => $user->getId(),
            'email' => $user->getEmail(),
            'roles' => $user->getRoles(),
            'name' => $name,
            'consumer' => $consumer ? [
                'id' => $consumer->getId(),
                'firstName' => $consumer->getFirstName(),
                'lastName' => $consumer->getLastName(),
                'phoneNumber' => $consumer->getPhoneNumber(),
                'preferredCategoryIds' => array_map(fn($c) => $c->getId(), $consumer->getPreferredCategories()->toArray()),
                'favoriteBusinessIds' => array_map(fn($b) => $b->getId(), $consumer->getFavoriteBusinesses()->toArray()),
            ] : null,
            'business' => $business ? [
                'id' => $business->getId(),
                'name' => $business->getName(),
                'city' => $business->getCity(),
                'street' => $business->getStreet(),
                'houseNumber' => $business->getHouseNumber(),
                'phoneNumber' => $business->getPhoneNumber(),
            ] : null,
        ];
    }
}

