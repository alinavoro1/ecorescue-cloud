<?php

namespace App\Controller\Api;

use App\Entity\ApiToken;
use App\Entity\Consumer;
use App\Entity\PasswordResetToken;
use App\Entity\User;
use App\Message\ReservationEventMessage;
use App\Repository\ApiTokenRepository;
use App\Repository\PasswordResetTokenRepository;
use App\Repository\UserRepository;
use App\Service\AccountDeletionService;
use App\Service\EcoMailer;
use App\Util\InputValidator;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/auth', name: 'api_auth_')]
final class AuthController extends AbstractController
{
    #[Route('/login', name: 'login', methods: ['POST'])]
    public function login(
        Request $request,
        UserRepository $userRepository,
        UserPasswordHasherInterface $passwordHasher,
        EntityManagerInterface $entityManager,
        ApiTokenRepository $apiTokenRepository,
        RateLimiterFactoryInterface $loginLimiter
    ): JsonResponse {
        $data = json_decode($request->getContent(), true) ?? [];
        $email = trim((string) ($data['email'] ?? ''));
        $password = (string) ($data['password'] ?? '');

        if ($email === '' || $password === '') {
            return new JsonResponse(['error' => 'Email and password are required'], Response::HTTP_BAD_REQUEST);
        }

        // Only failed attempts are counted (per email and IP); a successful login clears them
        $limiter = $loginLimiter->create(mb_strtolower($email) . '|' . $request->getClientIp());
        if ($limiter->consume(0)->getRemainingTokens() === 0) {
            return self::tooManyAttempts($limiter->consume(1)->getRetryAfter(), 'Too many failed login attempts.');
        }

        $user = $userRepository->findOneBy(['email' => $email]);
        if (!$user || !$passwordHasher->isPasswordValid($user, $password)) {
            $limiter->consume(1);

            return new JsonResponse(['error' => 'Invalid email or password'], Response::HTTP_UNAUTHORIZED);
        }
        $limiter->reset();

        // A new session for this device; other devices stay logged in
        $apiTokenRepository->removeUserTokens($user, true);
        $apiToken = new ApiToken($user);
        $entityManager->persist($apiToken);
        $entityManager->flush();

        return new JsonResponse([
            'token' => $apiToken->getToken(),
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

        $apiToken = new ApiToken($user);

        $entityManager->persist($consumer);
        $entityManager->persist($user);
        $entityManager->persist($apiToken);
        $entityManager->flush();

        $ecoMailer->sendWelcomeEmail($user->getEmail(), $firstName);

        return new JsonResponse([
            'message' => 'Registration successful',
            'token' => $apiToken->getToken(),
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
        EntityManagerInterface $entityManager,
        ApiTokenRepository $apiTokenRepository,
        RateLimiterFactoryInterface $loginLimiter
    ): JsonResponse {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Not authenticated'], Response::HTTP_UNAUTHORIZED);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $currentPassword = (string) ($data['currentPassword'] ?? '');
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
            if ($currentPassword === '') {
                return new JsonResponse(['error' => 'Your current password is required to change your email or password.'], Response::HTTP_BAD_REQUEST);
            }
            if ($passwordError = $this->checkCurrentPassword($user, $currentPassword, $passwordHasher, $loginLimiter)) {
                return $passwordError;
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
            // Log out every other device; keep the session that made the change
            $apiTokenRepository->removeUserTokens($user, false, self::bearerToken($request));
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

    /**
     * A customer deletes their own account. Active reservations are cancelled and the stores notified;
     * picked-up orders stay in the stores' history without the customer's name.
     * Business accounts are removed by an administrator, admin accounts cannot delete themselves.
     */
    #[Route('/account', name: 'delete_account', methods: ['DELETE'])]
    public function deleteAccount(
        Request $request,
        UserPasswordHasherInterface $passwordHasher,
        RateLimiterFactoryInterface $loginLimiter,
        AccountDeletionService $accountDeletionService
    ): JsonResponse {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Not authenticated'], Response::HTTP_UNAUTHORIZED);
        }

        $consumer = $user->getConsumer();
        if (!$consumer || $this->isGranted('ROLE_ADMIN') || $this->isGranted('ROLE_BUSINESS')) {
            return new JsonResponse(
                ['error' => 'Only customer accounts can be deleted here. Business accounts are removed by an administrator.'],
                Response::HTTP_FORBIDDEN
            );
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $password = (string) ($data['password'] ?? '');
        if ($password === '') {
            return new JsonResponse(['error' => 'Please enter your password to delete your account.'], Response::HTTP_BAD_REQUEST);
        }
        if ($passwordError = $this->checkCurrentPassword($user, $password, $passwordHasher, $loginLimiter)) {
            return $passwordError;
        }

        $accountDeletionService->deleteConsumer($consumer, ReservationEventMessage::BY_CUSTOMER_ACCOUNT_DELETION);

        return new JsonResponse(['message' => 'Your account has been deleted. Thank you for helping reduce food waste!']);
    }

    #[Route('/logout', name: 'logout', methods: ['POST'])]
    public function logout(Request $request, ApiTokenRepository $apiTokenRepository, EntityManagerInterface $entityManager): JsonResponse
    {
        // Only end the session of this device
        $token = self::bearerToken($request);
        $apiToken = $token ? $apiTokenRepository->findOneBy(['token' => $token]) : null;
        if ($apiToken) {
            $entityManager->remove($apiToken);
            $entityManager->flush();
        }

        return new JsonResponse(['message' => 'Logged out successfully']);
    }

    #[Route('/forgot-password', name: 'forgot_password', methods: ['POST'])]
    public function forgotPassword(
        Request $request,
        UserRepository $userRepository,
        PasswordResetTokenRepository $resetTokenRepository,
        EntityManagerInterface $entityManager,
        EcoMailer $ecoMailer,
        RateLimiterFactoryInterface $passwordResetLimiter,
        #[Autowire('%env(FRONTEND_URL)%')] string $frontendUrl
    ): JsonResponse {
        $data = json_decode($request->getContent(), true) ?? [];
        $email = trim((string) ($data['email'] ?? ''));

        if ($error = InputValidator::email($email)) {
            return new JsonResponse(['error' => $error], Response::HTTP_BAD_REQUEST);
        }

        // Stops anyone from flooding a mailbox with reset emails
        $limit = $passwordResetLimiter->create(mb_strtolower($email) . '|' . $request->getClientIp())->consume(1);
        if (!$limit->isAccepted()) {
            return self::tooManyAttempts($limit->getRetryAfter(), 'Too many password reset requests.');
        }

        $user = $userRepository->findOneBy(['email' => $email]);
        if ($user) {
            // Only the newest link works
            $resetTokenRepository->removeForUser($user);
            $plainToken = bin2hex(random_bytes(32));
            $entityManager->persist(new PasswordResetToken($user, $plainToken));
            $entityManager->flush();

            $ecoMailer->sendPasswordResetEmail(
                $user->getEmail(),
                rtrim($frontendUrl, '/') . '/reset-password?token=' . $plainToken
            );
        }

        // Same answer whether or not the account exists, so emails cannot be probed
        return new JsonResponse([
            'message' => 'If an account exists for this email, we have sent a link to reset the password. Check your inbox.',
        ]);
    }

    #[Route('/reset-password', name: 'reset_password', methods: ['POST'])]
    public function resetPassword(
        Request $request,
        PasswordResetTokenRepository $resetTokenRepository,
        ApiTokenRepository $apiTokenRepository,
        UserPasswordHasherInterface $passwordHasher,
        EntityManagerInterface $entityManager,
        RateLimiterFactoryInterface $loginLimiter
    ): JsonResponse {
        $data = json_decode($request->getContent(), true) ?? [];
        $plainToken = trim((string) ($data['token'] ?? ''));
        $password = (string) ($data['password'] ?? '');

        $resetToken = $plainToken !== '' ? $resetTokenRepository->findValid($plainToken) : null;
        if (!$resetToken) {
            return new JsonResponse(
                ['error' => 'This reset link is invalid or has expired. Please ask for a new one.'],
                Response::HTTP_BAD_REQUEST
            );
        }

        if ($error = InputValidator::password($password)) {
            return new JsonResponse(['error' => $error], Response::HTTP_BAD_REQUEST);
        }

        $user = $resetToken->getUser();
        $user->setPassword($passwordHasher->hashPassword($user, $password));
        $entityManager->flush();

        // The link works once, and every device logged in with the old password is logged out
        $resetTokenRepository->removeForUser($user);
        $apiTokenRepository->removeUserTokens($user, false);
        $loginLimiter->create(mb_strtolower($user->getEmail()) . '|' . $request->getClientIp())->reset();

        return new JsonResponse(['message' => 'Your password has been changed. You can now log in with the new password.']);
    }

    /**
     * Checks the password of a logged-in user (profile changes, account deletion).
     * Wrong guesses count like failed logins, so the password cannot be guessed from a stolen session.
     * Returns an error response, or null when the password is right.
     */
    private function checkCurrentPassword(
        User $user,
        string $password,
        UserPasswordHasherInterface $passwordHasher,
        RateLimiterFactoryInterface $loginLimiter
    ): ?JsonResponse {
        $limiter = $loginLimiter->create('account|' . $user->getId());
        if ($limiter->consume(0)->getRemainingTokens() === 0) {
            return self::tooManyAttempts($limiter->consume(1)->getRetryAfter(), 'Too many wrong passwords.');
        }

        if (!$passwordHasher->isPasswordValid($user, $password)) {
            $limiter->consume(1);

            return new JsonResponse(['error' => 'The current password you entered is incorrect.'], Response::HTTP_BAD_REQUEST);
        }

        $limiter->reset();

        return null;
    }

    /**
     * 429 response telling the user how long to wait.
     */
    private static function tooManyAttempts(\DateTimeImmutable $retryAfter, string $reason): JsonResponse
    {
        $seconds = max(1, $retryAfter->getTimestamp() - time());
        $minutes = (int) ceil($seconds / 60);

        return new JsonResponse(
            ['error' => sprintf('%s Please try again in %d minute%s.', $reason, $minutes, $minutes === 1 ? '' : 's')],
            Response::HTTP_TOO_MANY_REQUESTS,
            ['Retry-After' => (string) $seconds]
        );
    }

    private static function bearerToken(Request $request): ?string
    {
        $header = $request->headers->get('Authorization', '');

        return str_starts_with($header, 'Bearer ') ? substr($header, 7) : null;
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

