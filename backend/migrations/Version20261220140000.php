<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Per-device login sessions (api_token table) and keeping picked-up orders when a customer is deleted.
 */
final class Version20261220140000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Per-device API tokens; order.consumer_id nullable (ON DELETE SET NULL)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE api_token (id INT AUTO_INCREMENT NOT NULL, token VARCHAR(64) NOT NULL, created_at DATETIME NOT NULL, expires_at DATETIME NOT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_7BA2F5EB5F37A13B (token), INDEX IDX_7BA2F5EBA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE api_token ADD CONSTRAINT FK_7BA2F5EBA76ED395 FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE `order` DROP FOREIGN KEY `FK_F529939837FDBD6D`');
        $this->addSql('ALTER TABLE `order` CHANGE consumer_id consumer_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE `order` ADD CONSTRAINT FK_F529939837FDBD6D FOREIGN KEY (consumer_id) REFERENCES consumer (id) ON DELETE SET NULL');
        // Keep the users that are currently logged in: move their token into the new table
        $this->addSql('INSERT INTO api_token (token, created_at, expires_at, user_id) SELECT api_token, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), id FROM user WHERE api_token IS NOT NULL AND CHAR_LENGTH(api_token) <= 64');
        $this->addSql('DROP INDEX UNIQ_8D93D6497BA2F5EB ON user');
        $this->addSql('ALTER TABLE user DROP api_token');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE api_token DROP FOREIGN KEY FK_7BA2F5EBA76ED395');
        $this->addSql('DROP TABLE api_token');
        $this->addSql('ALTER TABLE `order` DROP FOREIGN KEY FK_F529939837FDBD6D');
        $this->addSql('ALTER TABLE `order` CHANGE consumer_id consumer_id INT NOT NULL');
        $this->addSql('ALTER TABLE `order` ADD CONSTRAINT `FK_F529939837FDBD6D` FOREIGN KEY (consumer_id) REFERENCES consumer (id)');
        $this->addSql('ALTER TABLE user ADD api_token VARCHAR(255) DEFAULT NULL');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_8D93D6497BA2F5EB ON user (api_token)');
    }
}
