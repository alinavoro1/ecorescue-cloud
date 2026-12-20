<?php

namespace App\Storage;

use Symfony\Component\HttpFoundation\File\UploadedFile;

/**
 * Where package photos are kept.
 *
 * Locally they go to public/uploads (LocalPhotoStorage). In Azure the App Service disk is not shared
 * between instances, so photos go to Blob Storage: add an implementation of this interface and
 * point the alias in config/services.yaml to it; the rest of the code does not change.
 */
interface PhotoStorageInterface
{
    /**
     * Saves the file and returns the value stored in Package::photo:
     * a path served by the API (/uploads/...) or an absolute https URL.
     */
    public function store(UploadedFile $file, string $folder): string;

    /**
     * Removes a photo previously returned by store(). Unknown paths are ignored.
     */
    public function delete(?string $photo): void;
}
