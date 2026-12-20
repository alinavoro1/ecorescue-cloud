<?php

namespace App\Entity;

use App\Repository\BusinessRepository;
use App\Util\OpeningHours;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: BusinessRepository::class)]
class Business
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 50)]
    private ?string $name = null;

    #[ORM\Column(length: 50)]
    private ?string $city = null;

    #[ORM\Column(length: 255)]
    private ?string $street = null;

    #[ORM\Column(length: 10)]
    private ?string $house_number = null;

    #[ORM\Column(length: 20)]
    private ?string $phone_number = null;

    #[ORM\ManyToOne(inversedBy: 'businesses')]
    #[ORM\JoinColumn(nullable: false)]
    private ?BusinessType $business_type = null;

    /**
     * @var Collection<int, Package>
     */
    #[ORM\OneToMany(
        targetEntity: Package::class,
        mappedBy: 'business',
        cascade: ['remove']
    )]
    private Collection $packages;

    #[ORM\OneToOne(mappedBy: 'business', cascade: ['persist', 'remove'])]
    private ?User $user = null;

    /**
     * Set when an administrator deletes the business: it is really deleted at that moment (the next midnight),
     * after the day's pickups. Until then it takes no new packages or reservations.
     */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $scheduled_deletion_at = null;

    /**
     * Weekly opening hours, see App\Util\OpeningHours for the format.
     */
    #[ORM\Column(type: 'json')]
    private array $opening_hours = [];
    public function __construct()
    {
        $this->packages = new ArrayCollection();
    }

    public function getId(): ?int
    {
        return $this->id;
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

    public function getCity(): ?string
    {
        return $this->city;
    }

    public function setCity(string $city): static
    {
        $this->city = self::normalizeCity($city);

        return $this;
    }

    /**
     * One spelling per city, so customers do not see "cluj-napoca" and "Cluj-Napoca" as two cities:
     * trims, collapses spaces, capitalizes each word (Romanian connector words stay lowercase).
     */
    public static function normalizeCity(string $city): string
    {
        $city = preg_replace('/\s+/u', ' ', trim($city));
        $city = preg_replace('/\s*-\s*/u', '-', $city);
        $city = mb_convert_case(mb_strtolower($city, 'UTF-8'), MB_CASE_TITLE, 'UTF-8');

        return preg_replace_callback(
            '/(?<=\s)(De|Din|La|Pe|Sub)(?=\s)/u',
            fn (array $m) => mb_strtolower($m[1], 'UTF-8'),
            $city
        );
    }

    public function getStreet(): ?string
    {
        return $this->street;
    }

    public function setStreet(string $street): static
    {
        $this->street = $street;

        return $this;
    }

    public function getHouseNumber(): ?string
    {
        return $this->house_number;
    }

    public function setHouseNumber(string $house_number): static
    {
        $this->house_number = $house_number;

        return $this;
    }

    public function getPhoneNumber(): ?string
    {
        return $this->phone_number;
    }

    public function setPhoneNumber(?string $phone_number): static
    {
        if ($phone_number !== null) {
            $digits = preg_replace('/\s+|-/', '', $phone_number);
            if (str_starts_with($digits, '+40')) {
                $digits = substr($digits, 3);
            } elseif (str_starts_with($digits, '40')) {
                $digits = substr($digits, 2);
            } elseif (str_starts_with($digits, '0')) {
                $digits = substr($digits, 1);
            }
            $this->phone_number = '+40' . $digits;
        } else {
            $this->phone_number = null;
        }

        return $this;
    }

    public function getBusinessType(): ?BusinessType
    {
        return $this->business_type;
    }

    public function setBusinessType(?BusinessType $business_type): static
    {
        $this->business_type = $business_type;

        return $this;
    }

    /**
     * @return Collection<int, Package>
     */
    public function getPackages(): Collection
    {
        return $this->packages;
    }

    public function addPackage(Package $package): static
    {
        if (!$this->packages->contains($package)) {
            $this->packages->add($package);
            $package->setBusiness($this);
        }

        return $this;
    }

    public function removePackage(Package $package): static
    {
        if ($this->packages->removeElement($package)) {
            // set the owning side to null (unless already changed)
            if ($package->getBusiness() === $this) {
                $package->setBusiness(null);
            }
        }

        return $this;
    }

    public function getUser(): ?User
    {
        return $this->user;
    }

    public function setUser(?User $user): static
    {
        // unset the owning side of the relation if necessary
        if ($user === null && $this->user !== null) {
            $this->user->setBusiness(null);
        }

        // set the owning side of the relation if necessary
        if ($user !== null && $user->getBusiness() !== $this) {
            $user->setBusiness($this);
        }

        $this->user = $user;

        return $this;
    }

    public function getScheduledDeletionAt(): ?\DateTimeImmutable
    {
        return $this->scheduled_deletion_at;
    }

    public function setScheduledDeletionAt(?\DateTimeImmutable $scheduledDeletionAt): static
    {
        $this->scheduled_deletion_at = $scheduledDeletionAt;

        return $this;
    }

    public function isScheduledForDeletion(): bool
    {
        return $this->scheduled_deletion_at !== null;
    }

    public function getOpeningHours(): array
    {
        return $this->opening_hours;
    }

    /**
     * @param array $openingHours already validated with OpeningHours::normalize()
     */
    public function setOpeningHours(array $openingHours): static
    {
        $this->opening_hours = $openingHours;

        return $this;
    }

    public function isOpenAt(\DateTimeImmutable $at): bool
    {
        return OpeningHours::isOpen($this->opening_hours, $at);
    }
}
