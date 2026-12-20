<?php

namespace App\Tests\Unit;

use App\Storage\LocalPhotoStorage;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\File\UploadedFile;

final class LocalPhotoStorageTest extends TestCase
{
    private string $publicDir;

    protected function setUp(): void
    {
        $this->publicDir = sys_get_temp_dir() . '/ecorescue_storage_' . bin2hex(random_bytes(4));
        mkdir($this->publicDir);
    }

    protected function tearDown(): void
    {
        foreach (glob($this->publicDir . '/uploads/packages/*') ?: [] as $file) {
            unlink($file);
        }
        @rmdir($this->publicDir . '/uploads/packages');
        @rmdir($this->publicDir . '/uploads');
        @rmdir($this->publicDir);
    }

    public function testStoresAndDeletesAPhoto(): void
    {
        $source = tempnam(sys_get_temp_dir(), 'img');
        // Smallest valid PNG (1x1)
        file_put_contents($source, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='));
        $storage = new LocalPhotoStorage($this->publicDir);

        $photo = $storage->store(new UploadedFile($source, 'photo.png', 'image/png', null, true), 'packages');

        $this->assertMatchesRegularExpression('#^/uploads/packages/[a-f0-9]{24}\.png$#', $photo);
        $this->assertFileExists($this->publicDir . $photo);

        $storage->delete($photo);
        $this->assertFileDoesNotExist($this->publicDir . $photo);
    }

    public function testIgnoresPathsItDidNotCreate(): void
    {
        $outside = $this->publicDir . '/keep.txt';
        file_put_contents($outside, 'x');
        $storage = new LocalPhotoStorage($this->publicDir);

        $storage->delete('/uploads/../keep.txt');
        $storage->delete('https://example.blob.core.windows.net/photos/a.png');
        $storage->delete(null);

        $this->assertFileExists($outside);
        unlink($outside);
    }
}
