<?php

namespace App\Repository;

use App\Entity\ApiToken;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<ApiToken>
 */
class ApiTokenRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, ApiToken::class);
    }

    public function findValidToken(string $token): ?ApiToken
    {
        $apiToken = $this->findOneBy(['token' => $token]);

        return ($apiToken && !$apiToken->isExpired()) ? $apiToken : null;
    }

    /**
     * Removes the user's expired tokens, and optionally every other session except $keep.
     */
    public function removeUserTokens(User $user, bool $onlyExpired, ?string $keep = null): void
    {
        $qb = $this->createQueryBuilder('t')
            ->delete()
            ->where('t.user = :user')
            ->setParameter('user', $user);

        if ($onlyExpired) {
            $qb->andWhere('t.expiresAt < :now')->setParameter('now', new \DateTimeImmutable());
        }
        if ($keep !== null) {
            $qb->andWhere('t.token != :keep')->setParameter('keep', $keep);
        }

        $qb->getQuery()->execute();
    }
}
