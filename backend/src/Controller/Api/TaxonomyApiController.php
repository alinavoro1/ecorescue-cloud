<?php

namespace App\Controller\Api;

use App\Entity\BusinessType;
use App\Entity\Category;
use App\Repository\BusinessTypeRepository;
use App\Repository\CategoryRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api', name: 'api_')]
final class TaxonomyApiController extends AbstractController
{
    // --- Categories ---

    #[Route('/categories', name: 'categories_list', methods: ['GET'])]
    public function listCategories(CategoryRepository $categoryRepository): JsonResponse
    {
        $categories = $categoryRepository->findAll();
        $data = array_map(fn(Category $c) => [
            'id' => $c->getId(),
            'name' => $c->getName(),
        ], $categories);

        return new JsonResponse($data);
    }

    #[Route('/categories', name: 'categories_create', methods: ['POST'])]
    public function createCategory(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');
        $data = json_decode($request->getContent(), true) ?? [];
        $name = trim($data['name'] ?? '');

        if (!$name) {
            return new JsonResponse(['error' => 'Name is required'], Response::HTTP_BAD_REQUEST);
        }
        if (mb_strlen($name) > 50) {
            return new JsonResponse(['error' => 'Name is too long (max 50 characters).'], Response::HTTP_BAD_REQUEST);
        }

        $category = new Category();
        $category->setName($name);
        $em->persist($category);
        $em->flush();

        return new JsonResponse(['id' => $category->getId(), 'name' => $category->getName()], Response::HTTP_CREATED);
    }

    #[Route('/categories/{id}', name: 'categories_update', methods: ['PUT'], requirements: ['id' => '\d+'])]
    public function updateCategory(int $id, Request $request, CategoryRepository $categoryRepository, EntityManagerInterface $em): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');
        $category = $categoryRepository->find($id);
        if (!$category) {
            return new JsonResponse(['error' => 'Category not found'], Response::HTTP_NOT_FOUND);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $name = trim($data['name'] ?? '');
        if (!$name) {
            return new JsonResponse(['error' => 'Name is required'], Response::HTTP_BAD_REQUEST);
        }
        if (mb_strlen($name) > 50) {
            return new JsonResponse(['error' => 'Name is too long (max 50 characters).'], Response::HTTP_BAD_REQUEST);
        }

        $category->setName($name);
        $em->flush();

        return new JsonResponse(['id' => $category->getId(), 'name' => $category->getName()]);
    }

    #[Route('/categories/{id}', name: 'categories_delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function deleteCategory(int $id, CategoryRepository $categoryRepository, EntityManagerInterface $em): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');
        $category = $categoryRepository->find($id);
        if (!$category) {
            return new JsonResponse(['error' => 'Category not found'], Response::HTTP_NOT_FOUND);
        }

        $packagesCount = $category->getPackages()->count();
        if ($packagesCount > 0) {
            return new JsonResponse([
                'error' => sprintf('This category cannot be deleted because it is used by %d package(s).', $packagesCount),
            ], Response::HTTP_CONFLICT);
        }

        $em->remove($category);
        $em->flush();

        return new JsonResponse(['message' => 'Category deleted']);
    }

    // --- Business Types ---

    #[Route('/business-types', name: 'business_types_list', methods: ['GET'])]
    public function listBusinessTypes(BusinessTypeRepository $businessTypeRepository): JsonResponse
    {
        $types = $businessTypeRepository->findAll();
        $data = array_map(fn(BusinessType $bt) => [
            'id' => $bt->getId(),
            'name' => $bt->getName(),
        ], $types);

        return new JsonResponse($data);
    }

    #[Route('/business-types', name: 'business_types_create', methods: ['POST'])]
    public function createBusinessType(Request $request, EntityManagerInterface $em): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');
        $data = json_decode($request->getContent(), true) ?? [];
        $name = trim($data['name'] ?? '');

        if (!$name) {
            return new JsonResponse(['error' => 'Name is required'], Response::HTTP_BAD_REQUEST);
        }
        if (mb_strlen($name) > 50) {
            return new JsonResponse(['error' => 'Name is too long (max 50 characters).'], Response::HTTP_BAD_REQUEST);
        }

        $bt = new BusinessType();
        $bt->setName($name);
        $em->persist($bt);
        $em->flush();

        return new JsonResponse(['id' => $bt->getId(), 'name' => $bt->getName()], Response::HTTP_CREATED);
    }

    #[Route('/business-types/{id}', name: 'business_types_update', methods: ['PUT'], requirements: ['id' => '\d+'])]
    public function updateBusinessType(int $id, Request $request, BusinessTypeRepository $businessTypeRepository, EntityManagerInterface $em): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');
        $bt = $businessTypeRepository->find($id);
        if (!$bt) {
            return new JsonResponse(['error' => 'Business type not found'], Response::HTTP_NOT_FOUND);
        }

        $data = json_decode($request->getContent(), true) ?? [];
        $name = trim($data['name'] ?? '');
        if (!$name) {
            return new JsonResponse(['error' => 'Name is required'], Response::HTTP_BAD_REQUEST);
        }
        if (mb_strlen($name) > 50) {
            return new JsonResponse(['error' => 'Name is too long (max 50 characters).'], Response::HTTP_BAD_REQUEST);
        }

        $bt->setName($name);
        $em->flush();

        return new JsonResponse(['id' => $bt->getId(), 'name' => $bt->getName()]);
    }

    #[Route('/business-types/{id}', name: 'business_types_delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function deleteBusinessType(int $id, BusinessTypeRepository $businessTypeRepository, EntityManagerInterface $em): JsonResponse
    {
        $this->denyAccessUnlessGranted('ROLE_ADMIN');
        $bt = $businessTypeRepository->find($id);
        if (!$bt) {
            return new JsonResponse(['error' => 'Business type not found'], Response::HTTP_NOT_FOUND);
        }

        $businessesCount = $bt->getBusinesses()->count();
        if ($businessesCount > 0) {
            return new JsonResponse([
                'error' => sprintf('This business type cannot be deleted because it is used by %d business(es).', $businessesCount),
            ], Response::HTTP_CONFLICT);
        }

        $em->remove($bt);
        $em->flush();

        return new JsonResponse(['message' => 'Business type deleted']);
    }
}

