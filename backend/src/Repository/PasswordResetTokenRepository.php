<?php

namespace App\Repository;

use App\Entity\PasswordResetToken;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<PasswordResetToken>
 */
class PasswordResetTokenRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, PasswordResetToken::class);
    }

    /**
     * The reset request for a token from an email link, if it exists and has not expired.
     */
    public function findValid(string $plainToken): ?PasswordResetToken
    {
        $resetToken = $this->findOneBy(['tokenHash' => PasswordResetToken::hash($plainToken)]);

        return $resetToken && !$resetToken->isExpired() ? $resetToken : null;
    }

    /**
     * Removes the user's reset links (an older link stops working when a new one is requested or used).
     */
    public function removeForUser(User $user): void
    {
        $this->createQueryBuilder('t')
            ->delete()
            ->where('t.user = :user')
            ->setParameter('user', $user)
            ->getQuery()
            ->execute();
    }
}
