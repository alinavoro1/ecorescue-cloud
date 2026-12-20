<?php

namespace App\Storage;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\File\UploadedFile;

/**
 * Keeps photos in public/uploads/<folder>, served by the API's web server.
 */
final class LocalPhotoStorage implements PhotoStorageInterface
{
    private const PUBLIC_PREFIX = '/uploads/';

    public function __construct(
        #[Autowire('%kernel.project_dir%/public')]
        private readonly string $publicDir,
    ) {
    }

    public function store(UploadedFile $file, string $folder): string
    {
        $folder = trim($folder, '/');
        $targetDir = $this->publicDir . self::PUBLIC_PREFIX . $folder;
        if (!is_dir($targetDir)) {
            mkdir($targetDir, 0775, true);
        }

        $extension = $file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'jpg';
        $filename = bin2hex(random_bytes(12)) . '.' . strtolower($extension);
        $file->move($targetDir, $filename);

        return self::PUBLIC_PREFIX . $folder . '/' . $filename;
    }

    public function delete(?string $photo): void
    {
        // Only files this storage created (no absolute URLs, no "..")
        if ($photo === null || !str_starts_with($photo, self::PUBLIC_PREFIX) || str_contains($photo, '..')) {
            return;
        }

        $path = $this->publicDir . $photo;
        if (is_file($path)) {
            @unlink($path);
        }
    }
}
