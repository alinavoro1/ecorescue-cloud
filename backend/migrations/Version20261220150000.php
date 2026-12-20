<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Platforms\MariaDBPlatform;
use Doctrine\DBAL\Platforms\MySQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * MariaDB keeps JSON columns as LONGTEXT; MySQL 8 has a real JSON type.
 * After importing a MariaDB dump into MySQL 8 (e.g. Azure Database for MySQL), convert user.roles.
 * Does nothing on MariaDB or when the column is already JSON.
 */
final class Version20261220150000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'MySQL 8: convert user.roles to the native JSON type (databases imported from MariaDB)';
    }

    public function up(Schema $schema): void
    {
        $platform = $this->connection->getDatabasePlatform();
        if (!$platform instanceof MySQLPlatform || $platform instanceof MariaDBPlatform) {
            return;
        }

        $type = $this->connection->fetchOne(
            "SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user' AND COLUMN_NAME = 'roles'"
        );
        if (strtolower((string) $type) === 'json') {
            return;
        }

        $this->addSql('ALTER TABLE user CHANGE roles roles JSON NOT NULL');
    }

    public function down(Schema $schema): void
    {
        // The JSON type is what the entity mapping expects on MySQL 8; nothing to undo
    }
}
