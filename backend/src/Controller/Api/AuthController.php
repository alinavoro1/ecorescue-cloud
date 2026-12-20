<?php

namespace App\Controller\Api;

use App\Entity\Consumer;
use App\Entity\User;
use App\Repository\UserRepository;
use App\Service\EcoMailer;
use App\Util\InputValidator;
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

        $validationError = InputValidator::first(
            InputValidator::email($email),
            InputValidator::password($password),
            InputValidator::text('First name', $firstName, 50),
            InputValidator::text('Last name', $lastName, 50),
            InputValidator::phone($phoneNumber),
        );
        if ($validationError) {
            return new JsonResponse(['error' => $validationError], Response::HTTP_BAD_REQUEST);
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

        $firstName = trim((string) ($data['firstName'] ?? ''));
        $lastName = trim((string) ($data['lastName'] ?? ''));
        $phoneNumber = trim((string) ($data['phoneNumber'] ?? ''));

        // Validate everything before changing anything
        $validationError = InputValidator::first(
            $emailChanged ? InputValidator::email($newEmail) : null,
            $passwordChanged ? InputValidator::password($newPassword) : null,
            $firstName !== '' ? InputValidator::text('First name', $firstName, 50) : null,
            $lastName !== '' ? InputValidator::text('Last name', $lastName, 50) : null,
            $phoneNumber !== '' ? InputValidator::phone($phoneNumber) : null,
        );
        if ($validationError) {
            return new JsonResponse(['error' => $validationError], Response::HTTP_BAD_REQUEST);
        }

        // Require current password when altering email or password
        if ($emailChanged || $passwordChanged) {
            if (empty($currentPassword)) {
                return new JsonResponse(['error' => 'Your current password is required to change your email or password.'], Response::HTTP_BAD_REQUEST);
            }
            if (!$passwordHasher->isPasswordValid($user, $currentPassword)) {
                return new JsonResponse(['error' => 'The current password you entered is incorrect.'], Response::HTTP_BAD_REQUEST);
            }
        }

        if ($emailChanged) {
            $existing = $userRepository->findOneBy(['email' => $newEmail]);
            if ($existing && $existing->getId() !== $user->getId()) {
                return new JsonResponse(['error' => 'Another account already uses this email address.'], Response::HTTP_CONFLICT);
            }
            $user->setEmail($newEmail);
        }

        if ($passwordChanged) {
            $user->setPassword($passwordHasher->hashPassword($user, $newPassword));
        }

        // Allow consumer attributes update if applicable
        $consumer = $user->getConsumer();
        if ($consumer) {
            if ($firstName !== '') {
                $consumer->setFirstName($firstName);
            }
            if ($lastName !== '') {
                $consumer->setLastName($lastName);
            }
            if ($phoneNumber !== '') {
                $consumer->setPhoneNumber($phoneNumber);
            }
        }

        $entityManager->flush();

        return new JsonResponse([
            'message' => 'Your profile has been updated successfully!',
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

