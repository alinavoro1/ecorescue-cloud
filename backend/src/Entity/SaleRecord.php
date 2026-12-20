<?php

namespace App\Entity;

use App\Repository\SaleRecordRepository;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: SaleRecordRepository::class)]
class SaleRecord
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    // Nullable so the history (and the platform's impact figures) stay when a business is deleted
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: 'SET NULL')]
    private ?Business $business = null;

    #[ORM\Column(length: 100)]
    private ?string $packageName = null;

    #[ORM\Column]
    private ?float $packagePrice = null;

    #[ORM\Column(length: 50, nullable: true)]
    private ?string $categoryName = null;

    #[ORM\Column]
    private ?\DateTimeImmutable $orderedAt = null;

    #[ORM\Column]
    private ?\DateTimeImmutable $fulfilledAt = null;

    #[ORM\Column(length: 20)]
    private ?string $status = 'fulfilled';

    // Who reserved the package; kept as history even after the order itself is cleaned up
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: 'SET NULL')]
    private ?Consumer $consumer = null;

    #[ORM\Column(nullable: true)]
    private ?int $weightGrams = null;

    #[ORM\Column(nullable: true)]
    private ?float $originalPrice = null;

    /**
     * Snapshot of an order at the moment it is fulfilled or cancelled.
     * Orders are deleted after a while, so statistics are always computed from these records.
     */
    public static function fromOrder(Order $order, string $status): self
    {
        $package = $order->getPackage();

        $record = new self();
        $record->setBusiness($package?->getBusiness());
        $record->setConsumer($order->getConsumer());
        $record->setPackageName($package?->getName() ?? 'Package');
        $record->setPackagePrice((float) ($package?->getPrice() ?? 0));
        $record->setOriginalPrice($package?->getOriginalPrice());
        $record->setWeightGrams($package?->getWeightGrams());
        $record->setCategoryName($package?->getCategory()?->getName());
        $record->setOrderedAt($order->getCreatedAt() ?? new \DateTimeImmutable());
        $record->setFulfilledAt($order->getFulfilledAt() ?? new \DateTimeImmutable());
        $record->setStatus($status);

        return $record;
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getConsumer(): ?Consumer
    {
        return $this->consumer;
    }

    public function setConsumer(?Consumer $consumer): static
    {
        $this->consumer = $consumer;

        return $this;
    }

    public function getWeightGrams(): ?int
    {
        return $this->weightGrams;
    }

    public function setWeightGrams(?int $weightGrams): static
    {
        $this->weightGrams = $weightGrams;

        return $this;
    }

    public function getOriginalPrice(): ?float
    {
        return $this->originalPrice;
    }

    public function setOriginalPrice(?float $originalPrice): static
    {
        $this->originalPrice = $originalPrice;

        return $this;
    }

    public function getBusiness(): ?Business
    {
        return $this->business;
    }

    public function setBusiness(?Business $business): static
    {
        $this->business = $business;
        return $this;
    }

    public function getPackageName(): ?string
    {
        return $this->packageName;
    }

    public function setPackageName(string $packageName): static
    {
        $this->packageName = $packageName;
        return $this;
    }

    public function getPackagePrice(): ?float
    {
        return $this->packagePrice;
    }

    public function setPackagePrice(float $packagePrice): static
    {
        $this->packagePrice = $packagePrice;
        return $this;
    }

    public function getCategoryName(): ?string
    {
        return $this->categoryName;
    }

    public function setCategoryName(?string $categoryName): static
    {
        $this->categoryName = $categoryName;
        return $this;
    }

    public function getOrderedAt(): ?\DateTimeImmutable
    {
        return $this->orderedAt;
    }

    public function setOrderedAt(\DateTimeImmutable $orderedAt): static
    {
        $this->orderedAt = $orderedAt;
        return $this;
    }

    public function getFulfilledAt(): ?\DateTimeImmutable
    {
        return $this->fulfilledAt;
    }

    public function setFulfilledAt(\DateTimeImmutable $fulfilledAt): static
    {
        $this->fulfilledAt = $fulfilledAt;
        return $this;
    }

    public function getStatus(): ?string
    {
        return $this->status;
    }

    public function setStatus(string $status): static
    {
        $this->status = $status;
        return $this;
    }
}
