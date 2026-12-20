<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Businesses deleted by an administrator are removed at midnight; their sales history is kept.
 */
final class Version20261220170000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Scheduled business deletion; keep sale records when a business is deleted';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE business ADD scheduled_deletion_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE sale_record DROP FOREIGN KEY FK_EF559153A89DB457');
        $this->addSql('ALTER TABLE sale_record CHANGE business_id business_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE sale_record ADD CONSTRAINT FK_EF559153A89DB457 FOREIGN KEY (business_id) REFERENCES business (id) ON DELETE SET NULL');
    }

    public function down(Schema $schema): void
    {
        // Records of deleted businesses have no business any more and cannot be restored
        $this->addSql('DELETE FROM sale_record WHERE business_id IS NULL');
        $this->addSql('ALTER TABLE sale_record DROP FOREIGN KEY FK_EF559153A89DB457');
        $this->addSql('ALTER TABLE sale_record CHANGE business_id business_id INT NOT NULL');
        $this->addSql('ALTER TABLE sale_record ADD CONSTRAINT FK_EF559153A89DB457 FOREIGN KEY (business_id) REFERENCES business (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE business DROP scheduled_deletion_at');
    }
}
