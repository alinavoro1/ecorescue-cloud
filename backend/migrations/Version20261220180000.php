<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Opening hours for businesses and a stored pickup deadline for reservations.
 * Existing businesses get Mon-Sat 08:00-22:00 and Sun 09:00-20:00 (editable on the business page);
 * existing reservations keep their two-hour pickup window.
 */
final class Version20261220180000 extends AbstractMigration
{
    private const DEFAULT_HOURS = '{"mon":{"open":"08:00","close":"22:00"},"tue":{"open":"08:00","close":"22:00"},'
        . '"wed":{"open":"08:00","close":"22:00"},"thu":{"open":"08:00","close":"22:00"},"fri":{"open":"08:00","close":"22:00"},'
        . '"sat":{"open":"08:00","close":"22:00"},"sun":{"open":"09:00","close":"20:00"}}';

    public function getDescription(): string
    {
        return 'Business opening hours and reservation pickup deadline';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE business ADD opening_hours JSON DEFAULT NULL');
        $this->addSql('UPDATE business SET opening_hours = ?', [self::DEFAULT_HOURS]);
        $this->addSql('ALTER TABLE business CHANGE opening_hours opening_hours JSON NOT NULL');

        $this->addSql('ALTER TABLE `order` ADD pickup_deadline DATETIME DEFAULT NULL');
        $this->addSql('UPDATE `order` SET pickup_deadline = DATE_ADD(created_at, INTERVAL 2 HOUR)');
        $this->addSql('ALTER TABLE `order` CHANGE pickup_deadline pickup_deadline DATETIME NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE `order` DROP pickup_deadline');
        $this->addSql('ALTER TABLE business DROP opening_hours');
    }
}
