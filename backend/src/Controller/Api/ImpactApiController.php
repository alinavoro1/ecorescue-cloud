<?php

namespace App\Controller\Api;

use App\Entity\Business;
use App\Entity\SaleRecord;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Food-waste impact figures.
 *
 * All numbers come from "fulfilled" sale records: one record is created every time an order is picked up,
 * and records are kept even after old orders are cleaned up, so each rescued package is counted exactly once.
 */
#[Route('/api/impact', name: 'api_impact_')]
final class ImpactApiController extends AbstractController
{
    // Used only for packages published without a weight
    private const DEFAULT_ESTIMATED_WEIGHT_KG = 1.2;
    // Common conversion factors
    private const CO2_KG_PER_FOOD_KG = 2.5;
    private const FOOD_KG_PER_MEAL = 0.4;
    private const CO2_KG_PER_TREE_PER_YEAR = 22;

    #[Route('/stats', name: 'stats', methods: ['GET'])]
    public function stats(EntityManagerInterface $em): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();

        if ($user && !$this->isGranted('ROLE_ADMIN')) {
            if ($this->isGranted('ROLE_BUSINESS')) {
                return $this->buildBusinessImpact($user, $em);
            }
            if ($this->isGranted('ROLE_CONSUMER')) {
                return $this->buildConsumerImpact($user, $em);
            }
        }

        return $this->buildGlobalImpact($em);
    }

    private function buildGlobalImpact(EntityManagerInterface $em): JsonResponse
    {
        $records = $this->findFulfilledRecords($em);
        $totals = $this->computeTotals($records);

        $categories = [];
        $businesses = [];
        foreach ($records as $r) {
            $kg = $this->recordWeightKg($r);

            $cat = $r->getCategoryName() ?? 'Other';
            $categories[$cat] ??= ['name' => $cat, 'count' => 0, 'kgSaved' => 0.0];
            $categories[$cat]['count']++;
            $categories[$cat]['kgSaved'] += $kg;

            $b = $r->getBusiness();
            if ($b !== null) {
                $businesses[$b->getId()] ??= [
                    'id' => $b->getId(),
                    'name' => $b->getName(),
                    'city' => $b->getCity(),
                    'packagesSaved' => 0,
                    'kgSaved' => 0.0,
                ];
                $businesses[$b->getId()]['packagesSaved']++;
                $businesses[$b->getId()]['kgSaved'] += $kg;
            }
        }

        $categories = array_values($categories);
        usort($categories, fn ($a, $b) => $b['count'] <=> $a['count']);
        foreach ($categories as &$c) {
            $c['kgSaved'] = round($c['kgSaved'], 1);
        }
        unset($c);

        $businesses = array_values($businesses);
        usort($businesses, fn ($a, $b) => $b['packagesSaved'] <=> $a['packagesSaved']);
        $topBusinesses = array_slice($businesses, 0, 5);
        foreach ($topBusinesses as &$b) {
            $b['kgSaved'] = round($b['kgSaved'], 1);
        }
        unset($b);

        return new JsonResponse($totals + [
            'scope' => 'global',
            'participatingStores' => $em->getRepository(Business::class)->count([]),
            'categories' => $categories,
            'topBusinesses' => $topBusinesses,
        ]);
    }

    private function buildBusinessImpact(User $user, EntityManagerInterface $em): JsonResponse
    {
        $business = $user->getBusiness();
        if (!$business) {
            return new JsonResponse(['error' => 'Business not found'], Response::HTTP_NOT_FOUND);
        }

        $records = $this->findFulfilledRecords($em, ['business' => $business]);
        $totalRevenue = array_sum(array_map(fn (SaleRecord $r) => (float) $r->getPackagePrice(), $records));

        return new JsonResponse($this->computeTotals($records) + [
            'scope' => 'business',
            'businessName' => $business->getName(),
            'totalRevenue' => round($totalRevenue, 2),
        ]);
    }

    private function buildConsumerImpact(User $user, EntityManagerInterface $em): JsonResponse
    {
        $consumer = $user->getConsumer();
        if (!$consumer) {
            return new JsonResponse(['error' => 'Consumer not found'], Response::HTTP_NOT_FOUND);
        }

        $records = $this->findFulfilledRecords($em, ['consumer' => $consumer]);

        return new JsonResponse($this->computeTotals($records) + [
            'scope' => 'consumer',
            'consumerName' => trim(($consumer->getFirstName() ?? '') . ' ' . ($consumer->getLastName() ?? '')),
        ]);
    }

    /**
     * @return SaleRecord[]
     */
    private function findFulfilledRecords(EntityManagerInterface $em, array $criteria = []): array
    {
        return $em->getRepository(SaleRecord::class)->findBy(['status' => 'fulfilled'] + $criteria);
    }

    /**
     * @param SaleRecord[] $records
     */
    private function computeTotals(array $records): array
    {
        $foodSavedKg = 0.0;
        $moneySaved = 0.0;

        foreach ($records as $r) {
            $foodSavedKg += $this->recordWeightKg($r);

            // Money saved is only known when the package had an original (pre-discount) price
            $original = $r->getOriginalPrice();
            if ($original !== null && $original > (float) $r->getPackagePrice()) {
                $moneySaved += $original - (float) $r->getPackagePrice();
            }
        }

        $co2SavedKg = $foodSavedKg * self::CO2_KG_PER_FOOD_KG;

        return [
            'packagesSaved' => count($records),
            'foodSavedKg' => round($foodSavedKg, 1),
            'co2SavedKg' => round($co2SavedKg, 1),
            'mealsRescued' => (int) round($foodSavedKg / self::FOOD_KG_PER_MEAL),
            'moneySaved' => round($moneySaved, 2),
            'treesEquivalent' => round($co2SavedKg / self::CO2_KG_PER_TREE_PER_YEAR, 1),
        ];
    }

    private function recordWeightKg(SaleRecord $record): float
    {
        $grams = $record->getWeightGrams();

        return ($grams !== null && $grams > 0) ? $grams / 1000 : self::DEFAULT_ESTIMATED_WEIGHT_KG;
    }
}
