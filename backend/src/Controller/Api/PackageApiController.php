<?php

namespace App\Controller\Api;

use App\Dto\PackageSearchFilter;
use App\Entity\Package;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\CategoryRepository;
use App\Repository\PackageRepository;
use App\Service\ReservationExpiryService;
use App\Storage\PhotoStorageInterface;
use App\Util\InputValidator;
use App\Util\OpeningHours;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/packages', name: 'api_packages_')]
final class PackageApiController extends AbstractController
{
    private const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

    public function __construct(private readonly PhotoStorageInterface $photoStorage)
    {
    }

    #[Route('', name: 'list', methods: ['GET'])]
    public function list(
        Request $request,
        PackageRepository $packageRepository,
        ReservationExpiryService $reservationExpiryService,
        CategoryRepository $categoryRepository,
        BusinessRepository $businessRepository
    ): JsonResponse {
        // Safety net in case the scheduler worker is not running
        $reservationExpiryService->expireOverdueReservations();

        /** @var User|null $user */
        $user = $this->getUser();
        $isAdmin = $this->isGranted('ROLE_ADMIN');
        $isBusiness = $this->isGranted('ROLE_BUSINESS');

        $filter = new PackageSearchFilter();
        $filter->name = $request->query->get('name');
        $filter->minPrice = $request->query->get('minPrice') !== null ? (float) $request->query->get('minPrice') : null;
        $filter->maxPrice = $request->query->get('maxPrice') !== null ? (float) $request->query->get('maxPrice') : null;
        $filter->city = $request->query->get('city');

        $catId = $request->query->get('category');
        if ($catId) {
            $filter->category = $categoryRepository->find((int) $catId);
        }

        $businessFilterId = $request->query->get('businessId');
        if ($businessFilterId) {
            $filter->business = $businessRepository->find((int) $businessFilterId);
        }

        // Business users see their own packages; admins see all packages (optionally filtered by businessId).
        // Both get them grouped as available / ongoing / expired.
        if ($isAdmin || ($isBusiness && $user?->getBusiness())) {
            $business = $isAdmin ? null : $user->getBusiness();
            $allPackages = $packageRepository->findByFilter($filter, $business, false);
            $threshold = new \DateTimeImmutable('-24 hours');

            $available = [];
            $ongoing = [];
            $expired = [];

            foreach ($allPackages as $pkg) {
                $order = $pkg->getConsumerOrder();
                $isExpired = ($pkg->getCreatedAt() !== null && $pkg->getCreatedAt() < $threshold);

                if ($order !== null && !$order->isFulfilled()) {
                    // Active reservation (expired reservations were already removed above)
                    $ongoing[] = $this->serializePackage($pkg);
                } elseif ($order !== null || $isExpired) {
                    // Picked up, or expired without being ordered
                    $expired[] = $this->serializePackage($pkg);
                } else {
                    $available[] = $this->serializePackage($pkg);
                }
            }

            return new JsonResponse([
                'available' => $available,
                'ongoing' => $ongoing,
                'expired' => $expired,
                'total' => count($allPackages),
            ]);
        }

        // Consumers / Public: exclude ordered packages
        $consumer = $user?->getConsumer();
        $packages = $packageRepository->findByFilter($filter, null, true, $consumer);

        $favoritePackages = [];
        if ($consumer) {
            $favs = $packageRepository->findByFavoriteBusinesses($consumer, $filter);
            $favoritePackages = array_map([$this, 'serializePackage'], $favs);
        }

        return new JsonResponse([
            'packages' => self::openStoresFirst(array_map([$this, 'serializePackage'], $packages)),
            'favoritePackages' => self::openStoresFirst($favoritePackages),
        ]);
    }

    /**
     * Packages of stores that are closed right now cannot be reserved: they go to the end of the list
     * (the order within each group stays the same).
     */
    private static function openStoresFirst(array $packages): array
    {
        usort($packages, fn (array $a, array $b) => (int) !($a['business']['openStatus']['isOpenNow'] ?? true)
            <=> (int) !($b['business']['openStatus']['isOpenNow'] ?? true));

        return $packages;
    }

    /**
     * Cities that have partner businesses, with how many packages are available there and how many
     * of them come from stores that are open right now.
     */
    #[Route('/cities', name: 'cities', methods: ['GET'])]
    public function cities(PackageRepository $packageRepository, BusinessRepository $businessRepository): JsonResponse
    {
        $counts = $packageRepository->countAvailableByCity();

        return new JsonResponse(array_map(
            fn (string $city) => [
                'city' => $city,
                'availablePackages' => $counts[$city]['total'] ?? 0,
                // Of those, the ones from stores that are open right now (the others can be reserved when they open)
                'openNowPackages' => $counts[$city]['openNow'] ?? 0,
            ],
            $businessRepository->findUniqueCities()
        ));
    }

    #[Route('/{id}', name: 'show', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function show(int $id, PackageRepository $packageRepository): JsonResponse
    {
        $package = $packageRepository->find($id);
        if (!$package) {
            return new JsonResponse(['error' => 'Package not found'], Response::HTTP_NOT_FOUND);
        }

        return new JsonResponse($this->serializePackage($package));
    }

    #[Route('', name: 'create', methods: ['POST'])]
    public function create(
        Request $request,
        EntityManagerInterface $entityManager,
        CategoryRepository $categoryRepository,
        BusinessRepository $businessRepository
    ): JsonResponse {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$this->isGranted('ROLE_BUSINESS') && !$this->isGranted('ROLE_ADMIN')) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        $business = $user?->getBusiness();
        if ($this->isGranted('ROLE_ADMIN') && $request->request->get('businessId')) {
            $business = $businessRepository->find((int) $request->request->get('businessId'));
        }

        if (!$business) {
            return new JsonResponse(['error' => 'Business profile not found'], Response::HTTP_BAD_REQUEST);
        }

        if ($business->isScheduledForDeletion()) {
            return new JsonResponse(['error' => 'This business will be deleted tonight and cannot publish new packages.'], Response::HTTP_CONFLICT);
        }

        $package = new Package();
        $package->setBusiness($business);
        $package->setCreatedAt(new \DateTimeImmutable());

        if ($inputError = $this->applyPackageInput($package, $this->readPackageInput($request), $categoryRepository, true)) {
            return new JsonResponse(['error' => $inputError], Response::HTTP_BAD_REQUEST);
        }

        // Handle photo upload
        if ($uploadError = $this->handlePhotoUpload($request, $package)) {
            return $uploadError;
        }

        $entityManager->persist($package);
        $entityManager->flush();

        return new JsonResponse($this->serializePackage($package), Response::HTTP_CREATED);
    }

    #[Route('/{id}', name: 'update', methods: ['POST', 'PUT'], requirements: ['id' => '\d+'])]
    public function update(
        int $id,
        Request $request,
        PackageRepository $packageRepository,
        CategoryRepository $categoryRepository,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        $package = $packageRepository->find($id);
        if (!$package) {
            return new JsonResponse(['error' => 'Package not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isOwner = $user?->getBusiness() && $user->getBusiness()->getId() === $package->getBusiness()->getId();
        if (!$this->isGranted('ROLE_ADMIN') && !$isOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        $threshold = new \DateTimeImmutable('-24 hours');
        if ($package->getConsumerOrder() !== null || ($package->getCreatedAt() !== null && $package->getCreatedAt() < $threshold)) {
            return new JsonResponse(['error' => 'Reserved or expired packages cannot be edited.'], Response::HTTP_BAD_REQUEST);
        }

        if ($inputError = $this->applyPackageInput($package, $this->readPackageInput($request), $categoryRepository, false)) {
            return new JsonResponse(['error' => $inputError], Response::HTTP_BAD_REQUEST);
        }

        if ($uploadError = $this->handlePhotoUpload($request, $package)) {
            return $uploadError;
        }

        $entityManager->flush();

        return new JsonResponse($this->serializePackage($package));
    }

    #[Route('/{id}', name: 'delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function delete(
        int $id,
        PackageRepository $packageRepository,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        $package = $packageRepository->find($id);
        if (!$package) {
            return new JsonResponse(['error' => 'Package not found'], Response::HTTP_NOT_FOUND);
        }

        /** @var User|null $user */
        $user = $this->getUser();
        $isOwner = $user?->getBusiness() && $user->getBusiness()->getId() === $package->getBusiness()->getId();
        if (!$this->isGranted('ROLE_ADMIN') && !$isOwner) {
            return new JsonResponse(['error' => 'Access denied'], Response::HTTP_FORBIDDEN);
        }

        $threshold = new \DateTimeImmutable('-24 hours');
        if ($package->getConsumerOrder() !== null || ($package->getCreatedAt() !== null && $package->getCreatedAt() < $threshold)) {
            return new JsonResponse(['error' => 'Reserved or expired packages cannot be deleted.'], Response::HTTP_BAD_REQUEST);
        }

        $photo = $package->getPhoto();
        $entityManager->remove($package);
        $entityManager->flush();
        $this->photoStorage->delete($photo);

        return new JsonResponse(['message' => 'Package deleted successfully']);
    }

    /**
     * Package fields from a multipart form (used by the frontend) or from a JSON body.
     */
    private function readPackageInput(Request $request): array
    {
        $data = $request->request->all();
        if (empty($data) && $request->getContent()) {
            $json = json_decode($request->getContent(), true);
            $data = is_array($json) ? $json : [];
        }

        return $data;
    }

    /**
     * Validates the input and applies it to the package. Returns an error message, or null on success.
     * On create every main field is required; on update missing fields keep their current value.
     * The discount percentage is always computed here from the original price and the price.
     */
    private function applyPackageInput(Package $package, array $data, CategoryRepository $categoryRepository, bool $isCreate): ?string
    {
        $has = fn (string $key) => array_key_exists($key, $data) && $data[$key] !== null && $data[$key] !== '';

        if ($isCreate && (!$has('name') || !$has('description') || !$has('price') || !$has('categoryId'))) {
            return 'Name, description, price and category are required.';
        }

        $name = $has('name') ? trim((string) $data['name']) : $package->getName();
        $description = $has('description') ? trim((string) $data['description']) : $package->getDescription();

        $textError = InputValidator::first(
            InputValidator::text('Name', (string) $name, 100),
            InputValidator::text('Description', (string) $description, 255, 5),
        );
        if ($textError) {
            return $textError;
        }

        $price = $package->getPrice();
        if ($has('price')) {
            if (!is_numeric($data['price']) || (float) $data['price'] <= 0 || (float) $data['price'] > 10000) {
                return 'The price must be a number greater than 0 (max 10,000 lei).';
            }
            $price = round((float) $data['price'], 2);
        }

        $category = $package->getCategory();
        if ($has('categoryId')) {
            $category = $categoryRepository->find((int) $data['categoryId']);
            if (!$category) {
                return 'Category not found.';
            }
        }

        // An empty original price removes the discount
        $originalPrice = array_key_exists('originalPrice', $data) ? null : $package->getOriginalPrice();
        if ($has('originalPrice')) {
            if (!is_numeric($data['originalPrice'])) {
                return 'The original price must be a number.';
            }
            $originalPrice = round((float) $data['originalPrice'], 2);
        }
        if ($originalPrice !== null && $originalPrice <= $price) {
            return 'The original price must be greater than the discounted price.';
        }

        $weightGrams = $package->getWeightGrams();
        if (array_key_exists('weightGrams', $data)) {
            $weightGrams = null;
            if ($has('weightGrams')) {
                if (!ctype_digit((string) $data['weightGrams']) || (int) $data['weightGrams'] <= 0 || (int) $data['weightGrams'] > 100000) {
                    return 'The weight must be a whole number of grams between 1 and 100,000.';
                }
                $weightGrams = (int) $data['weightGrams'];
            }
        }

        $package->setName($name);
        $package->setDescription($description);
        $package->setPrice($price);
        $package->setCategory($category);
        $package->setOriginalPrice($originalPrice);
        $package->setDiscountPercentage(
            $originalPrice !== null ? (int) round(($originalPrice - $price) / $originalPrice * 100) : null
        );
        $package->setWeightGrams($weightGrams);

        // Prices set by the business replace any automatic Happy Hour discount
        if ($isCreate || $has('price') || array_key_exists('originalPrice', $data)) {
            $package->setHappyHourDiscount(false);
        }

        return null;
    }

    private function handlePhotoUpload(Request $request, Package $package): ?JsonResponse
    {
        /** @var UploadedFile|null $photoFile */
        $photoFile = $request->files->get('photo');
        if (!$photoFile) {
            return null;
        }

        if (!$photoFile->isValid()) {
            return new JsonResponse(
                ['error' => 'Photo upload failed: ' . $photoFile->getErrorMessage()],
                Response::HTTP_BAD_REQUEST
            );
        }

        if ($photoFile->getSize() > self::MAX_PHOTO_BYTES) {
            return new JsonResponse(
                ['error' => 'The image is too large (max 2 MB).'],
                Response::HTTP_BAD_REQUEST
            );
        }

        $allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        $mimeType = $photoFile->getMimeType();
        if ($mimeType === null || !in_array($mimeType, $allowedMimeTypes, true)) {
            return new JsonResponse(
                ['error' => 'Invalid image format. Allowed: JPG, PNG, WEBP, GIF.'],
                Response::HTTP_BAD_REQUEST
            );
        }

        // A new photo replaces the old one
        $previous = $package->getPhoto();
        $package->setPhoto($this->photoStorage->store($photoFile, 'packages'));
        $this->photoStorage->delete($previous);

        return null;
    }

    public function serializePackage(Package $pkg): array
    {
        $business = $pkg->getBusiness();
        $order = $pkg->getConsumerOrder();

        return [
            'id' => $pkg->getId(),
            'name' => $pkg->getName(),
            'description' => $pkg->getDescription(),
            'price' => $pkg->getPrice(),
            'originalPrice' => $pkg->getOriginalPrice(),
            'discountPercentage' => $pkg->getDiscountPercentage(),
            // True only for the evening Happy Hour price cut (not for a regular discount set by the business)
            'isHappyHour' => $pkg->isHappyHourDiscount(),
            'weightGrams' => $pkg->getWeightGrams(),
            'photo' => $pkg->getPhoto(),
            'createdAt' => $pkg->getCreatedAt()?->format(\DateTimeInterface::ATOM),
            'isOrdered' => $order !== null,
            'isFulfilled' => $order?->isFulfilled() ?? false,
            'category' => [
                'id' => $pkg->getCategory()?->getId(),
                'name' => $pkg->getCategory()?->getName(),
            ],
            'business' => $business ? [
                'id' => $business->getId(),
                'name' => $business->getName(),
                'city' => $business->getCity(),
                'street' => $business->getStreet(),
                'houseNumber' => $business->getHouseNumber(),
                'phoneNumber' => $business->getPhoneNumber(),
                'type' => $business->getBusinessType()?->getName(),
                'openingHours' => $business->getOpeningHours(),
                'openStatus' => OpeningHours::status($business->getOpeningHours(), new \DateTimeImmutable()),
            ] : null,
        ];
    }
}

