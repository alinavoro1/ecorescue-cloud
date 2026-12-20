<?php

namespace App\Tests\Unit;

use App\Entity\Business;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class BusinessCityTest extends TestCase
{
    public static function cities(): iterable
    {
        yield ['cluj-napoca', 'Cluj-Napoca'];
        yield ['  CRAIOVA ', 'Craiova'];
        yield ['cluj - napoca', 'Cluj-Napoca'];
        yield ['târgu   mureș', 'Târgu Mureș'];
        yield ['baia de aramă', 'Baia de Aramă'];
        yield ['drobeta-turnu severin', 'Drobeta-Turnu Severin'];
    }

    #[DataProvider('cities')]
    public function testCityIsStoredInOneSpelling(string $typed, string $stored): void
    {
        $this->assertSame($stored, (new Business())->setCity($typed)->getCity());
    }
}
