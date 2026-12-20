<?php

declare(strict_types=1);

namespace App\DataFixtures;

use App\Entity\Order;
use App\Entity\Package;
use App\Entity\SaleRecord;
use App\Repository\BusinessRepository;
use App\Repository\CategoryRepository;
use App\Repository\ConsumerRepository;
use Doctrine\Bundle\FixturesBundle\Fixture;
use Doctrine\Persistence\ObjectManager;

class PresentationFixture extends Fixture
{
    public function __construct(
        private BusinessRepository $businessRepository,
        private CategoryRepository $categoryRepository,
        private ConsumerRepository $consumerRepository,
    ) {}

    public function load(ObjectManager $manager): void
    {
        $businesses = $this->businessRepository->findAll();
        $categories = $this->categoryRepository->findAll();
        $consumers  = $this->consumerRepository->findAll();

        if (empty($businesses) || empty($categories) || empty($consumers)) {
            throw new \RuntimeException('Ensure businesses, categories and consumers exist in DB first.');
        }

        $packageNames = [
            'Fresh Croissants Box', 'Lunch Special Pasta', 'Vegetarian Salad Combo',
            'Artisan Sourdough', 'Chocolate Muffin Bag', 'Gluten-Free Bread Mix',
            'Afternoon Tea Sweets', 'Gourmet Bagel Box', 'Quiche & Tart Box',
            'Berry Delight Cake Slice', 'Espresso Snack Deal', 'Club Sandwich Rescue',
            'Vegan Protein Bowl', 'Fruit Basket Deal', 'Artisan Cheese Platter'
        ];

        $descriptions = [
            'Prepared fresh today, perfect for a quick snack.',
            'Delicious surplus from our daily menu.',
            'Carefully packed end-of-day special.',
            'Help us reduce food waste with this surprise bag!',
        ];

        $newPackages = [];
        $createdTime = new \DateTimeImmutable(); 

        for ($i = 0; $i < 30; $i++) {
            $business = $businesses[$i % count($businesses)];
            $category = $categories[$i % count($categories)];

            $package = new Package();
            $package->setName($packageNames[$i % count($packageNames)] . ' (Fresh #' . ($i + 1) . ')');
            $package->setDescription($descriptions[$i % count($descriptions)]);
            $package->setPrice(round(mt_rand(1200, 2800) / 100, 2));
            $package->setPhoto(null);
            $package->setCreatedAt($createdTime);
            $package->setCategory($category);
            $package->setBusiness($business);

            $manager->persist($package);
            $newPackages[] = $package;
        }

        $manager->flush();

        
        for ($i = 0; $i < 10; $i++) {
            $business = $businesses[$i % count($businesses)];
            $category = $categories[$i % count($categories)];
            $consumer = $consumers[$i % count($consumers)];

            $package = new Package();
            $package->setName($packageNames[$i % count($packageNames)] . ' (Past Fulf. #' . ($i + 1) . ')');
            $package->setDescription('Past fulfilled package');
            $package->setPrice(round(mt_rand(1000, 2500) / 100, 2));
            $package->setPhoto(null);
            // Reserved and picked up while the store was open
            [$reservedAt, $deadline, $pickedUpAt] = DemoOpeningHours::pastReservation(
                $business->getOpeningHours(),
                new \DateTimeImmutable(sprintf('-%d days', $i + 1))
            );
            $package->setCreatedAt($reservedAt->modify('-1 hour'));
            $package->setCategory($category);
            $package->setBusiness($business);
            $manager->persist($package);

            $order = new Order();
            $order->setCreatedAt($reservedAt);
            $order->setPickupDeadline($deadline);
            $order->setPackage($package);
            $order->setConsumer($consumer);
            $order->setFulfilledAt($pickedUpAt);
            $manager->persist($order);
            // Same as the real flow: fulfilling an order always creates a sale record
            $manager->persist(SaleRecord::fromOrder($order, 'fulfilled'));
        }

        
        for ($i = 0; $i < 40; $i++) {
            $business = $businesses[$i % count($businesses)];
            $category = $categories[$i % count($categories)];

            [$orderedAt, , $fulfilledAt] = DemoOpeningHours::pastReservation(
                $business->getOpeningHours(),
                new \DateTimeImmutable(sprintf('-%d days', mt_rand(1, 5)))
            );

            $record = new SaleRecord();
            $record->setBusiness($business);
            $record->setPackageName($packageNames[$i % count($packageNames)]);
            $record->setPackagePrice(round(mt_rand(1000, 3000) / 100, 2));
            $record->setCategoryName($category->getName());
            $record->setOrderedAt($orderedAt);
            $record->setFulfilledAt($fulfilledAt);
            $record->setStatus(($i % 6 === 0) ? 'cancelled' : 'fulfilled');

            $manager->persist($record);
        }

        $manager->flush();
    }
}
