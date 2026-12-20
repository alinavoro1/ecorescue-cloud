<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Sale records become the single source of truth for statistics:
 *  - they now keep the consumer, the package weight and the original price;
 *  - existing fulfilled orders are linked to / copied into sale records.
 * Packages get a flag that marks automatic Happy Hour discounts.
 */
final class Version20261220130000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add consumer/weight/original price to sale_record (with backfill) and package.happy_hour_discount';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE package ADD happy_hour_discount TINYINT DEFAULT 0 NOT NULL');
        $this->addSql('ALTER TABLE sale_record ADD weight_grams INT DEFAULT NULL, ADD original_price DOUBLE PRECISION DEFAULT NULL, ADD consumer_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE sale_record ADD CONSTRAINT FK_EF55915337FDBD6D FOREIGN KEY (consumer_id) REFERENCES consumer (id) ON DELETE SET NULL');
        $this->addSql('CREATE INDEX IDX_EF55915337FDBD6D ON sale_record (consumer_id)');

        // 1. Enrich the sale records of fulfilled orders that still exist
        $this->addSql(<<<'SQL'
            UPDATE sale_record sr
            JOIN package p ON p.business_id = sr.business_id AND p.name = sr.package_name
            JOIN `order` o ON o.package_id = p.id AND o.created_at = sr.ordered_at AND o.fulfilled_at IS NOT NULL
            SET sr.consumer_id = o.consumer_id, sr.weight_grams = p.weight_grams, sr.original_price = p.original_price
            WHERE sr.status = 'fulfilled' AND sr.consumer_id IS NULL
            SQL);

        // 2. Fulfilled orders that never got a sale record (e.g. older data) get one now
        $this->addSql(<<<'SQL'
            INSERT INTO sale_record (business_id, consumer_id, package_name, package_price, original_price, weight_grams, category_name, ordered_at, fulfilled_at, status)
            SELECT p.business_id, o.consumer_id, p.name, p.price, p.original_price, p.weight_grams, c.name, o.created_at, o.fulfilled_at, 'fulfilled'
            FROM `order` o
            JOIN package p ON p.id = o.package_id
            LEFT JOIN category c ON c.id = p.category_id
            WHERE o.fulfilled_at IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM sale_record sr
                WHERE sr.business_id = p.business_id AND sr.package_name = p.name
                  AND sr.ordered_at = o.created_at AND sr.status = 'fulfilled'
              )
            SQL);

        // 3. Discounts that look exactly like the automatic Happy Hour one (25% off the original price)
        $this->addSql(<<<'SQL'
            UPDATE package SET happy_hour_discount = 1
            WHERE discount_percentage = 25 AND original_price IS NOT NULL AND ABS(price - ROUND(original_price * 0.75, 2)) < 0.01
            SQL);
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE package DROP happy_hour_discount');
        $this->addSql('ALTER TABLE sale_record DROP FOREIGN KEY FK_EF55915337FDBD6D');
        $this->addSql('DROP INDEX IDX_EF55915337FDBD6D ON sale_record');
        $this->addSql('ALTER TABLE sale_record DROP weight_grams, DROP original_price, DROP consumer_id');
    }
}
