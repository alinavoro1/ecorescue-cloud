<?php

namespace App\Entity;

use App\Repository\PackageRepository;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: PackageRepository::class)]
class Package
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 255)]
    private ?string $description = null;

    #[ORM\Column(length: 100)]
    private ?string $name = null;

    #[ORM\Column]
    private ?float $price = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $photo = null;

    #[ORM\Column]
    private ?\DateTimeImmutable $created_at = null;

    #[ORM\ManyToOne(inversedBy: 'packages')]
    #[ORM\JoinColumn(nullable: false)]
    private ?Category $category = null;

    #[ORM\ManyToOne(inversedBy: 'packages')]
    #[ORM\JoinColumn(nullable: false)]
    private ?Business $business = null;

    #[ORM\OneToOne(mappedBy: 'package', cascade: ['persist', 'remove'])]
    private ?Order $consumer_order = null;

    #[ORM\Column(nullable: true)]
    private ?float $originalPrice = null;

    #[ORM\Column(nullable: true)]
    private ?int $discountPercentage = null;

    #[ORM\Column(nullable: true)]
    private ?int $weightGrams = null;

    // True when the current discount was applied automatically by the Happy Hour command
    // (as opposed to a discount set by the business itself)
    #[ORM\Column(options: ['default' => false])]
    private bool $happyHourDiscount = false;

    public function isHappyHourDiscount(): bool
    {
        return $this->happyHourDiscount;
    }

    public function setHappyHourDiscount(bool $happyHourDiscount): static
    {
        $this->happyHourDiscount = $happyHourDiscount;

        return $this;
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getDescription(): ?string
    {
        return $this->description;
    }

    public function setDescription(string $description): static
    {
        $this->description = $description;

        return $this;
    }

    public function getName(): ?string
    {
        return $this->name;
    }

    public function setName(string $name): static
    {
        $this->name = $name;

        return $this;
    }

    public function getPrice(): ?float
    {
        return $this->price;
    }

    public function setPrice(float $price): static
    {
        $this->price = $price;

        return $this;
    }

    public function getPhoto(): ?string
    {
        return $this->photo;
    }

    public function setPhoto(?string $photo): static
    {
        $this->photo = $photo;

        return $this;
    }

    public function getCreatedAt(): ?\DateTimeImmutable
    {
        return $this->created_at;
    }

    public function setCreatedAt(\DateTimeImmutable $created_at): static
    {
        $this->created_at = $created_at;

        return $this;
    }

    public function getCategory(): ?Category
    {
        return $this->category;
    }

    public function setCategory(?Category $category): static
    {
        $this->category = $category;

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

    public function getConsumerOrder(): ?Order
    {
        return $this->consumer_order;
    }

    public function setConsumerOrder(Order $consumer_order): static
    {
        if ($consumer_order->getPackage() !== $this) {
            $consumer_order->setPackage($this);
        }

        $this->consumer_order = $consumer_order;

        return $this;
    }

    /**
     * Detaches the order when it is cancelled/expired. Needed because the order is cascade-persisted
     * from the package: without this, a later flush would insert the deleted order again.
     */
    public function releaseOrder(): static
    {
        $this->consumer_order = null;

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

    public function getDiscountPercentage(): ?int
    {
        return $this->discountPercentage;
    }

    public function setDiscountPercentage(?int $discountPercentage): static
    {
        $this->discountPercentage = $discountPercentage;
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

    public function __construct()
    {
        $this->created_at = new \DateTimeImmutable();
    }
}
