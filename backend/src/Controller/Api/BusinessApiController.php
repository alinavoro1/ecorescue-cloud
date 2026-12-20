<?php

namespace App\Controller\Api;

use App\Dto\BusinessSearchFilter;
use App\Entity\Business;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\BusinessTypeRepository;
use App\Repository\OrderRepository;
use App\Repository\PackageRepository;
use App\Repository\SaleRecordRepository;
use App\Repository\UserRepository;
use App\Util\InputValidator;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/businesses', name: 'api_businesses_')]
final class BusinessApiController extends AbstractController
{
    #[Route('', name: 'list', methods: ['GET'])]
    public function list(
        Request $request,
        BusinessRepository $businessRepository,
        BusinessTypeRepository $businessTypeRepository
    ): JsonResponse {
        $filter = new BusinessSearchFilter();
        $filter->name = $request->query->get('name');
        $filter->city = $request->query->get('city');

        $typeId = $request->query->get('businessTypeId');
        if ($typeId) {
            $filter->businessType = $businessTypeRepository->find((int) $typeId);
        }

        $businesses = $businessRepository->findByFilter($filter);

        return new JsonResponse([
            'businesses' => array_map([$this, 'serializeBusiness'], $businesses),
            'cities' => $businessRepository->findUniqueCities(),
        ]);
    }

    #[Route('/cities', name: 'cities', methods: ['GET'])]
    public function cities(BusinessRepository $businessRepository): JsonResponse
    {
        return new JsonResponse($businessRepository->findUniqueCities());
    }

    #[Route('/{id}', name: 'show', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function show(int $id, BusinessRepository $businessRepository): JsonResponse
    {
        $business = $businessRepository->find($id);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        $packages = [];
        foreach ($business->getPackages() as $package) {
            $order = $package->getConsumerOrder();
            $threshold = new \DateTimeImmutable('-24 hours');
            $isExpired = ($package->getCreatedAt() !== null && $package->getCreatedAt() < $threshold);
            if ($order === null && !$isExpired) {
                $packages[] = [
                    'id' => $package->getId(),
                    'name' => $package->getName(),
                    'description' => $package->getDescription(),
                    'price' => $package->getPrice(),
                    'originalPrice' => $package->getOriginalPrice(),
                    'discountPercentage' => $package->getDiscountPercentage(),
                    'isHappyHour' => $package->isHappyHourDiscount(),
                    'weightGrams' => $package->getWeightGrams(),
                    'photo' => $package->getPhoto(),
                    'category' => $package->getCategory()?->getName(),
                ];
            }
        }

        $data = $this->serializeBusiness($business);
        $data['activePackages'] = $packages;

        return new JsonResponse($data);
    }

    #[Route('', name: 'create', methods: ['POST'])]
    public function create(
        Request $request,
        EntityManagerInterface $entityManager,
        BusinessTypeRepository $businessTypeRepository,
        UserRepository $userRepository,
        UserPasswordHasherInterface $passwordHasher
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $data = json_decode($request->getContent(), true) ?? [];
        $name = trim($data['name'] ?? '');
        $city = trim($data['city'] ?? '');
        $street = trim($data['street'] ?? '');
        $houseNumber = trim($data['houseNumber'] ?? '');
        $phoneNumber = trim($data['phoneNumber'] ?? '');
        $typeId = (int) ($data['businessTypeId'] ?? 0);
        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (!$name || !$city || !$street || !$houseNumber || !$phoneNumber || !$typeId) {
            return new JsonResponse(['error' => 'All business details are required.'], Response::HTTP_BAD_REQUEST);
        }

        $validationError = $this->validateBusinessFields($name, $city, $street, $houseNumber, $phoneNumber);
        if ($validationError) {
            return new JsonResponse(['error' => $validationError], Response::HTTP_BAD_REQUEST);
        }

        // The login account is optional, but if one field is given both are needed
        if ($email !== '' || $password !== '') {
            $accountError = InputValidator::first(
                InputValidator::email($email),
                InputValidator::password($password),
            );
            if ($accountError) {
                return new JsonResponse(['error' => $accountError], Response::HTTP_BAD_REQUEST);
            }
            if ($userRepository->findOneBy(['email' => $email])) {
                return new JsonResponse(['error' => 'Email is already in use.'], Response::HTTP_CONFLICT);
            }
        }

        $businessType = $businessTypeRepository->find($typeId);
        if (!$businessType) {
            return new JsonResponse(['error' => 'Business type not found.'], Response::HTTP_BAD_REQUEST);
        }

        $business = new Business();
        $business->setName($name);
        $business->setCity($city);
        $business->setStreet($street);
        $business->setHouseNumber($houseNumber);
        $business->setPhoneNumber($phoneNumber);
        $business->setBusinessType($businessType);
        $entityManager->persist($business);

        // Optional initial user creation (already validated above)
        if ($email !== '' && $password !== '') {
            $user = new User();
            $user->setEmail($email);
            $user->setRoles(['ROLE_BUSINESS']);
            $user->setPassword($passwordHasher->hashPassword($user, $password));
            $business->setUser($user); // keeps both sides of the relation in sync
            $entityManager->persist($user);
        }

        $entityManager->flush();

        return new JsonResponse($this->serializeBusiness($business), Response::HTTP_CREATED);
    }

    #[Route('/{id}/create-account', name: 'create_account', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function createAccount(
        int $id,
        Request $request,
        BusinessRepository $businessRepository,
        UserRepository $userRepository,
        EntityManagerInterface $entityManager,
        UserPasswordHasherInterface $passwordHasher
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $business = $businessRepository->find($id);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        if ($business->getUser()) {
            return new JsonResponse(['error' => 'This business already has an account. Credentials cannot be modified.'], Response::HTTP_BAD_REQUEST);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        if (!$email || !$password) {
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
            return new JsonResponse(['error' => 'Email is already in use.'], Response::HTTP_CONFLICT);
        }

        $user = new User();
        $user->setEmail($email);
        $user->setRoles(['ROLE_BUSINESS']);
        $user->setPassword($passwordHasher->hashPassword($user, $password));
        $business->setUser($user); // keeps both sides of the relation in sync

        $entityManager->persist($user);
        $entityManager->flush();

        return new JsonResponse($this->serializeBusiness($business));
    }

    #[Route('/{id}', name: 'update', methods: ['PUT'], requirements: ['id' => '\d+'])]
    public function update(
        int $id,
        Request $request,
        BusinessRepository $businessRepository,
        BusinessTypeRepository $businessTypeRepository,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        $business = $businessRepository->find($id);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isOwner = $user?->getBusiness() && $user->getBusiness()->getId() === $business->getId();
        if (!$this->isGranted('ROLE_ADMIN') && !$isOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true) ?? [];

        // Empty fields keep their current value
        $name = trim((string) ($data['name'] ?? '')) ?: $business->getName();
        $city = trim((string) ($data['city'] ?? '')) ?: $business->getCity();
        $street = trim((string) ($data['street'] ?? '')) ?: $business->getStreet();
        $houseNumber = trim((string) ($data['houseNumber'] ?? '')) ?: $business->getHouseNumber();
        $phoneNumber = trim((string) ($data['phoneNumber'] ?? ''));

        $validationError = $this->validateBusinessFields(
            $name, $city, $street, $houseNumber, $phoneNumber !== '' ? $phoneNumber : null
        );
        if ($validationError) {
            return new JsonResponse(['error' => $validationError], Response::HTTP_BAD_REQUEST);
        }

        $business->setName($name);
        $business->setCity($city);
        $business->setStreet($street);
        $business->setHouseNumber($houseNumber);
        if ($phoneNumber !== '') {
            $business->setPhoneNumber($phoneNumber);
        }

        if (!empty($data['businessTypeId'])) {
            $type = $businessTypeRepository->find((int) $data['businessTypeId']);
            if ($type) $business->setBusinessType($type);
        }

        $entityManager->flush();

        return new JsonResponse($this->serializeBusiness($business));
    }

    #[Route('/{id}', name: 'delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function delete(
        int $id,
        BusinessRepository $businessRepository,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');

        $business = $businessRepository->find($id);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        $entityManager->remove($business);
        $entityManager->flush();

        return new JsonResponse(['message' => 'Business deleted successfully']);
    }

    #[Route('/{id}/stats', name: 'stats', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function stats(
        int $id,
        Request $request,
        BusinessRepository $businessRepository,
        SaleRecordRepository $saleRecordRepository
    ): JsonResponse {
        $business = $businessRepository->find($id);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isOwner = $user?->getBusiness() && $user->getBusiness()->getId() === $business->getId();
        if (!$this->isGranted('ROLE_ADMIN') && !$isOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        $period = $request->query->get('period', 'all_time');
        $allowedPeriods = ['all_time', 'last_month', 'last_week', 'today'];
        if (!in_array($period, $allowedPeriods)) {
            $period = 'all_time';
        }

        $records = $saleRecordRepository->getRecordsByPeriod($business, $period);

        $fulfilledRecords = array_filter($records, fn($r) => $r->getStatus() === 'fulfilled');
        $cancelledRecords = array_filter($records, fn($r) => $r->getStatus() === 'cancelled');

        $totalRevenue = 0.0;
        foreach ($fulfilledRecords as $r) {
            $totalRevenue += $r->getPackagePrice();
        }

        $monthlyGrouped = [];
        foreach ($fulfilledRecords as $r) {
            $month = $r->getOrderedAt()->format('Y-m');
            $monthlyGrouped[$month] = ($monthlyGrouped[$month] ?? 0.0) + $r->getPackagePrice();
        }
        $monthlyRevenue = [];
        foreach ($monthlyGrouped as $m => $tot) {
            $monthlyRevenue[] = ['month' => $m, 'total' => round($tot, 2)];
        }

        $categoryGrouped = [];
        foreach ($fulfilledRecords as $r) {
            $cat = $r->getCategoryName() ?? 'Unknown';
            if (!isset($categoryGrouped[$cat])) {
                $categoryGrouped[$cat] = ['total' => 0, 'revenue' => 0.0];
            }
            $categoryGrouped[$cat]['total']++;
            $categoryGrouped[$cat]['revenue'] += $r->getPackagePrice();
        }
        $categoryStats = [];
        foreach ($categoryGrouped as $name => $statsData) {
            $categoryStats[] = [
                'categoryName' => $name,
                'total' => $statsData['total'],
                'revenue' => round($statsData['revenue'], 2)
            ];
        }
        usort($categoryStats, fn($a, $b) => $b['total'] <=> $a['total']);

        return new JsonResponse([
            'business' => $this->serializeBusiness($business),
            'totalRevenue' => round($totalRevenue, 2),
            'totalOrders' => count($fulfilledRecords),
            'totalCancelled' => count($cancelledRecords),
            'monthlyRevenue' => $monthlyRevenue,
            'categoryStats' => $categoryStats,
            'period' => $period,
        ]);
    }

    #[Route('/{id}/dashboard', name: 'dashboard', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function dashboard(
        int $id,
        BusinessRepository $businessRepository,
        PackageRepository $packageRepository,
        OrderRepository $orderRepository,
        SaleRecordRepository $saleRecordRepository
    ): JsonResponse {
        $business = $businessRepository->find($id);
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isOwner = $user?->getBusiness() && $user->getBusiness()->getId() === $business->getId();
        if (!$this->isGranted('ROLE_ADMIN') && !$isOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        $packages = $packageRepository->findBy(['business' => $business], ['created_at' => 'DESC']);
        $totalPublished = count($packages);

        $now = new \DateTimeImmutable();
        $threshold24h = new \DateTimeImmutable('-24 hours');

        $totalReserved = 0;
        $totalAvailable = 0;
        $serializedPackages = [];

        foreach ($packages as $pkg) {
            $order = $pkg->getConsumerOrder();
            $isExpired = $pkg->getCreatedAt() !== null && $pkg->getCreatedAt() < $threshold24h;

            $status = 'available';
            if ($order !== null) {
                if ($order->getFulfilledAt() !== null) {
                    $status = 'fulfilled';
                } else {
                    $limitTime = $order->getCreatedAt()?->modify('+2 hours');
                    if ($limitTime && $limitTime > $now) {
                        $status = 'reserved';
                        $totalReserved++;
                    } else {
                        $status = 'expired_reservation';
                    }
                }
            } elseif ($isExpired) {
                $status = 'expired';
            } else {
                $status = 'available';
                $totalAvailable++;
            }

            $serializedPackages[] = [
                'id' => $pkg->getId(),
                'name' => $pkg->getName(),
                'description' => $pkg->getDescription(),
                'price' => (float) $pkg->getPrice(),
                'originalPrice' => $pkg->getOriginalPrice() ? (float) $pkg->getOriginalPrice() : null,
                'discountPercentage' => $pkg->getDiscountPercentage(),
                'isHappyHour' => $pkg->isHappyHourDiscount(),
                'weightGrams' => $pkg->getWeightGrams(),
                'category' => $pkg->getCategory()?->getName(),
                'photo' => $pkg->getPhoto(),
                'createdAt' => $pkg->getCreatedAt()?->format(\DateTimeInterface::ATOM),
                'status' => $status,
                'orderId' => $order?->getId(),
                'consumerName' => $order?->getConsumer() ? $order->getConsumer()->getFirstName() . ' ' . $order->getConsumer()->getLastName() : null,
            ];
        }

        // Reservation history from active orders and historical sale records
        $reservationHistory = [];

        // 1. Current orders for this business
        $activeOrders = $orderRepository->createQueryBuilder('o')
            ->join('o.package', 'p')
            ->where('p.business = :business')
            ->setParameter('business', $business)
            ->orderBy('o.created_at', 'DESC')
            ->getQuery()
            ->getResult();

        // A fulfilled order also has a matching "fulfilled" sale record (same package name and order time).
        // We keep the order row (it has the customer details) and skip the duplicate sale record below.
        $fulfilledOrderKeys = [];

        foreach ($activeOrders as $o) {
            $pkg = $o->getPackage();
            $limitTime = $o->getCreatedAt()?->modify('+2 hours');
            $isFulfilled = $o->getFulfilledAt() !== null;
            $isOngoing = !$isFulfilled && ($limitTime && $limitTime > $now);

            $status = $isFulfilled ? 'fulfilled' : ($isOngoing ? 'ongoing' : 'expired');

            if ($isFulfilled) {
                $key = ($pkg?->getName() ?? '') . '|' . $o->getCreatedAt()?->getTimestamp();
                $fulfilledOrderKeys[$key] = ($fulfilledOrderKeys[$key] ?? 0) + 1;
            }

            $consumer = $o->getConsumer();
            $reservationHistory[] = [
                'id' => $o->getId(),
                'type' => 'order',
                'packageId' => $pkg?->getId(),
                'packageName' => $pkg?->getName() ?? 'Package',
                'packagePrice' => $pkg ? (float) $pkg->getPrice() : 0.0,
                'consumerId' => $consumer?->getId(),
                'consumerName' => $consumer ? ($consumer->getFirstName() . ' ' . $consumer->getLastName()) : 'Customer',
                'consumerPhone' => $consumer?->getPhoneNumber(),
                'createdAt' => $o->getCreatedAt()?->format(\DateTimeInterface::ATOM),
                'limitTime' => $limitTime?->format(\DateTimeInterface::ATOM),
                'fulfilledAt' => $o->getFulfilledAt()?->format(\DateTimeInterface::ATOM),
                'status' => $status,
                'canFulfill' => $isOngoing,
                'canCancel' => $isOngoing,
            ];
        }

        // 2. Historical sale records for this business
        $saleRecords = $saleRecordRepository->findBy(['business' => $business], ['fulfilledAt' => 'DESC']);
        $totalFulfilledSales = 0;
        $totalRevenue = 0.0;

        foreach ($saleRecords as $sr) {
            if ($sr->getStatus() === 'fulfilled') {
                $totalFulfilledSales++;
                $totalRevenue += $sr->getPackagePrice();

                // Already listed above as a fulfilled order
                $key = $sr->getPackageName() . '|' . $sr->getOrderedAt()?->getTimestamp();
                if (($fulfilledOrderKeys[$key] ?? 0) > 0) {
                    $fulfilledOrderKeys[$key]--;
                    continue;
                }
            }

            $reservationHistory[] = [
                'id' => 'hist_' . $sr->getId(),
                'type' => 'sale_record',
                'packageName' => $sr->getPackageName(),
                'packagePrice' => (float) $sr->getPackagePrice(),
                'consumerName' => 'Customer',
                'consumerPhone' => null,
                'createdAt' => $sr->getOrderedAt()?->format(\DateTimeInterface::ATOM),
                'fulfilledAt' => $sr->getFulfilledAt()?->format(\DateTimeInterface::ATOM),
                'status' => $sr->getStatus(),
                'canFulfill' => false,
                'canCancel' => false,
            ];
        }

        // Newest first, regardless of whether the row comes from an order or a sale record
        usort($reservationHistory, fn ($a, $b) => strcmp($b['createdAt'] ?? '', $a['createdAt'] ?? ''));

        return new JsonResponse([
            'business' => $this->serializeBusiness($business),
            'kpis' => [
                'totalPublished' => $totalPublished,
                'totalReserved' => $totalReserved,
                'totalAvailable' => $totalAvailable,
                'totalFulfilled' => $totalFulfilledSales,
                'totalRevenue' => round($totalRevenue, 2),
            ],
            'reservationHistory' => $reservationHistory,
            'packages' => $serializedPackages,
        ]);
    }

    public function serializeBusiness(Business $b): array
    {
        $data = [
            'id' => $b->getId(),
            'name' => $b->getName(),
            'city' => $b->getCity(),
            'street' => $b->getStreet(),
            'houseNumber' => $b->getHouseNumber(),
            'phoneNumber' => $b->getPhoneNumber(),
            'businessType' => [
                'id' => $b->getBusinessType()?->getId(),
                'name' => $b->getBusinessType()?->getName(),
            ],
        ];

        // Login details are private: only admins and the business owner may see them
        if ($this->canSeePrivateDetails($b)) {
            $data['hasAccount'] = $b->getUser() !== null;
            $data['userEmail'] = $b->getUser()?->getEmail();
        }

        return $data;
    }

    /**
     * Limits match the database columns. Pass null as phone to skip that check.
     */
    private function validateBusinessFields(string $name, string $city, string $street, string $houseNumber, ?string $phoneNumber): ?string
    {
        return InputValidator::first(
            InputValidator::text('Business name', $name, 50),
            InputValidator::text('City', $city, 50),
            InputValidator::text('Street', $street, 255),
            InputValidator::text('House number', $houseNumber, 10),
            $phoneNumber !== null ? InputValidator::phone($phoneNumber) : null,
        );
    }

    private function canSeePrivateDetails(Business $b): bool
    {
        if ($this->isGranted('ROLE_ADMIN')) {
            return true;
        }

        /** @var User|null $user */
        $user = $this->getUser();

        return $user?->getBusiness() !== null && $user->getBusiness()->getId() === $b->getId();
    }
}

