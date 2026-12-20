<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Adds the pieces of the schema that were created outside of migrations
 * (notification table, user.api_token) and makes sale records follow their business on delete.
 *
 * The checks against $schema keep this migration safe for databases where
 * these objects were already created manually (e.g. with doctrine:schema:update).
 */
final class Version20261220120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add notification table and user.api_token; cascade sale_record deletes with their business';
    }

    public function up(Schema $schema): void
    {
        $user = $schema->getTable('user');
        if (!$user->hasColumn('api_token')) {
            $this->addSql('ALTER TABLE user ADD api_token VARCHAR(255) DEFAULT NULL');
        }
        if (!$user->hasIndex('UNIQ_8D93D6497BA2F5EB')) {
            $this->addSql('CREATE UNIQUE INDEX UNIQ_8D93D6497BA2F5EB ON user (api_token)');
        }

        if (!$schema->hasTable('notification')) {
            $this->addSql('CREATE TABLE notification (id INT AUTO_INCREMENT NOT NULL, title VARCHAR(255) NOT NULL, message LONGTEXT NOT NULL, type VARCHAR(50) NOT NULL, is_read TINYINT NOT NULL, created_at DATETIME NOT NULL, related_order_id INT DEFAULT NULL, related_package_id INT DEFAULT NULL, user_id INT NOT NULL, INDEX IDX_BF5476CAA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
            $this->addSql('ALTER TABLE notification ADD CONSTRAINT FK_BF5476CAA76ED395 FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE');
        }

        if ($schema->getTable('sale_record')->hasForeignKey('FK_EF559153A89DB457')) {
            $this->addSql('ALTER TABLE sale_record DROP FOREIGN KEY FK_EF559153A89DB457');
        }
        $this->addSql('ALTER TABLE sale_record ADD CONSTRAINT FK_EF559153A89DB457 FOREIGN KEY (business_id) REFERENCES business (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE sale_record DROP FOREIGN KEY FK_EF559153A89DB457');
        $this->addSql('ALTER TABLE sale_record ADD CONSTRAINT FK_EF559153A89DB457 FOREIGN KEY (business_id) REFERENCES business (id)');
        $this->addSql('ALTER TABLE notification DROP FOREIGN KEY FK_BF5476CAA76ED395');
        $this->addSql('DROP TABLE notification');
        $this->addSql('DROP INDEX UNIQ_8D93D6497BA2F5EB ON user');
        $this->addSql('ALTER TABLE user DROP api_token');
    }
}
