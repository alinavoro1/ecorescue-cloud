<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261202110300 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add optional weight_grams column to package table';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE package ADD weight_grams INT DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE package DROP weight_grams');
    }
}

