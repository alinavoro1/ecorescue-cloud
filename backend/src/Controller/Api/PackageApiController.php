<?php

namespace App\Controller\Api;

use App\Dto\PackageSearchFilter;
use App\Entity\Package;
use App\Entity\User;
use App\Repository\BusinessRepository;
use App\Repository\CategoryRepository;
use App\Repository\OrderRepository;
use App\Repository\PackageRepository;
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
    #[Route('', name: 'list', methods: ['GET'])]
    public function list(
        Request $request,
        PackageRepository $packageRepository,
        OrderRepository $orderRepository,
        CategoryRepository $categoryRepository,
        BusinessRepository $businessRepository,
        EntityManagerInterface $entityManager
    ): JsonResponse {
        $orderRepository->deleteExpiredOrders();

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

        // If user is a Business user and looking at own packages
        if ($isBusiness && $user?->getBusiness()) {
            $business = $user->getBusiness();
            $allPackages = $packageRepository->findByFilter($filter, $business, false);
            $threshold = new \DateTimeImmutable('-24 hours');

            $available = [];
            $ongoing = [];
            $expired = [];
            $needFlush = false;

            foreach ($allPackages as $pkg) {
                $order = $pkg->getConsumerOrder();
                $isExpired = ($pkg->getCreatedAt() !== null && $pkg->getCreatedAt() < $threshold);
                $isOrdered = ($order !== null);
                $isFulfilled = ($order !== null && $order->isFulfilled());

                if ($isFulfilled || ($isOrdered && $isExpired)) {
                    $expired[] = $this->serializePackage($pkg);
                } elseif ($isOrdered) {
                    $ongoing[] = $this->serializePackage($pkg);
                } elseif (!$isExpired) {
                    $available[] = $this->serializePackage($pkg);
                } else {
                    $entityManager->remove($pkg);
                    $needFlush = true;
                }
            }

            if ($needFlush) {
                $entityManager->flush();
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
            'packages' => array_map([$this, 'serializePackage'], $packages),
            'favoritePackages' => $favoritePackages,
        ]);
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

        $json = json_decode($request->getContent(), true) ?? [];

        $name = $json['name'] ?? $request->request->get('name');
        $description = $json['description'] ?? $request->request->get('description');
        $price = (float) ($json['price'] ?? $request->request->get('price'));
        $categoryId = (int) ($json['categoryId'] ?? $request->request->get('categoryId'));

        if (!$name || !$description || $price <= 0 || !$categoryId) {
            return new JsonResponse(['error' => 'Invalid package data'], Response::HTTP_BAD_REQUEST);
        }

        $category = $categoryRepository->find($categoryId);
        if (!$category) {
            return new JsonResponse(['error' => 'Category not found'], Response::HTTP_BAD_REQUEST);
        }

        $package = new Package();
        $package->setName($name);
        $package->setDescription($description);
        $package->setPrice($price);
        $package->setCategory($category);
        $package->setBusiness($business);
        $package->setCreatedAt(new \DateTimeImmutable());

        $originalPrice = $json['originalPrice'] ?? $request->request->get('originalPrice');
        if ($originalPrice !== null && $originalPrice !== '') {
            $package->setOriginalPrice((float) $originalPrice);
        }

        $discount = $json['discountPercentage'] ?? $request->request->get('discountPercentage');
        if ($discount !== null && $discount !== '') {
            $package->setDiscountPercentage((int) $discount);
        }

        $weightGrams = $json['weightGrams'] ?? $request->request->get('weightGrams');
        if ($weightGrams !== null && $weightGrams !== '' && (int) $weightGrams > 0) {
            $package->setWeightGrams((int) $weightGrams);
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
            return new JsonResponse(['error' => 'Ongoing or expired packages cannot be edited'], Response::HTTP_BAD_REQUEST);
        }

        $data = $request->request->all();
        if (empty($data) && $request->getContent()) {
            $data = json_decode($request->getContent(), true) ?? [];
        }

        if (!empty($data['name'])) $package->setName($data['name']);
        if (!empty($data['description'])) $package->setDescription($data['description']);
        if (isset($data['price']) && (float) $data['price'] > 0) $package->setPrice((float) $data['price']);
        if (!empty($data['categoryId'])) {
            $cat = $categoryRepository->find((int) $data['categoryId']);
            if ($cat) $package->setCategory($cat);
        }

        if (isset($data['originalPrice'])) {
            $package->setOriginalPrice($data['originalPrice'] ? (float) $data['originalPrice'] : null);
        }
        if (isset($data['discountPercentage'])) {
            $package->setDiscountPercentage($data['discountPercentage'] ? (int) $data['discountPercentage'] : null);
        }
        if (array_key_exists('weightGrams', $data)) {
            $weight = (int) $data['weightGrams'];
            $package->setWeightGrams($weight > 0 ? $weight : null);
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
            return new JsonResponse(['error' => 'Ongoing or ordered packages cannot be deleted'], Response::HTTP_BAD_REQUEST);
        }

        $entityManager->remove($package);
        $entityManager->flush();

        return new JsonResponse(['message' => 'Package deleted successfully']);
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

        $allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        $mimeType = $photoFile->getMimeType();
        if ($mimeType === null || !in_array($mimeType, $allowedMimeTypes, true)) {
            return new JsonResponse(
                ['error' => 'Invalid image format. Allowed: JPG, PNG, WEBP, GIF.'],
                Response::HTTP_BAD_REQUEST
            );
        }

        $uploadDir = $this->getParameter('kernel.project_dir') . '/public/uploads/packages';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0777, true);
        }

        $extension = $photoFile->guessExtension() ?: $photoFile->getClientOriginalExtension() ?: 'jpg';
        $newFilename = uniqid() . '.' . $extension;
        $photoFile->move($uploadDir, $newFilename);
        $package->setPhoto('/uploads/packages/' . $newFilename);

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
            ] : null,
        ];
    }
}

