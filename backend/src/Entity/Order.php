<?php

namespace App\Entity;

use App\Repository\OrderRepository;
use App\Util\OpeningHours;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: OrderRepository::class)]
#[ORM\Table(name: '`order`')]
#[ORM\HasLifecycleCallbacks]
class Order
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column]
    private ?\DateTimeImmutable $created_at = null;

    #[ORM\OneToOne(inversedBy: 'consumer_order', cascade: ['persist'])]
    #[ORM\JoinColumn(nullable: false)]
    private ?Package $package = null;

    // Nullable so a picked-up order stays in the history when the customer account is deleted
    #[ORM\ManyToOne(inversedBy: 'orders')]
    #[ORM\JoinColumn(nullable: true, onDelete: 'SET NULL')]
    private ?Consumer $consumer = null;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $fulfilled_at = null;

    /**
     * Until when the customer can pick the package up: two hours after the reservation,
     * but not later than the store's closing time that day.
     */
    #[ORM\Column]
    private ?\DateTimeImmutable $pickup_deadline = null;

    public function getId(): ?int
    {
        return $this->id;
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

    public function getPackage(): ?Package
    {
        return $this->package;
    }

    public function setPackage(Package $package): static
    {
        $this->package = $package;

        return $this;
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

    public function getFulfilledAt(): ?\DateTimeImmutable
    {
        return $this->fulfilled_at;
    }

    public function setFulfilledAt(?\DateTimeImmutable $dt): static
    {
        $this->fulfilled_at = $dt;
        return $this;
    }

    public function isFulfilled(): bool
    {
        return $this->fulfilled_at !== null;
    }

    public function getPickupDeadline(): ?\DateTimeImmutable
    {
        return $this->pickup_deadline ?? $this->created_at?->modify(OpeningHours::PICKUP_WINDOW);
    }

    public function setPickupDeadline(\DateTimeImmutable $pickupDeadline): static
    {
        $this->pickup_deadline = $pickupDeadline;

        return $this;
    }

    public function isPickupOverdue(?\DateTimeImmutable $now = null): bool
    {
        $deadline = $this->getPickupDeadline();

        return $deadline !== null && $deadline < ($now ?? new \DateTimeImmutable());
    }

    /**
     * Orders created without an explicit deadline (demo data, old code paths) get the default two hours.
     */
    #[ORM\PrePersist]
    public function setDefaultPickupDeadline(): void
    {
        if ($this->pickup_deadline === null && $this->created_at !== null) {
            $this->pickup_deadline = $this->created_at->modify(OpeningHours::PICKUP_WINDOW);
        }
    }
}
