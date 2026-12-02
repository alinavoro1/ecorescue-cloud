<?php

namespace App\Controller\Api;

use App\Entity\Notification;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/notifications', name: 'api_notifications_')]
final class NotificationApiController extends AbstractController
{
    #[Route('', name: 'list', methods: ['GET'])]
    public function list(EntityManagerInterface $em): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Unauthorized'], Response::HTTP_UNAUTHORIZED);
        }

        $repo = $em->getRepository(Notification::class);
        $notifications = $repo->findBy(['user' => $user], ['createdAt' => 'DESC'], 30);

        $unreadCount = $repo->count(['user' => $user, 'isRead' => false]);

        $data = array_map(function (Notification $n) {
            return [
                'id' => $n->getId(),
                'title' => $n->getTitle(),
                'message' => $n->getMessage(),
                'type' => $n->getType(),
                'isRead' => $n->isRead(),
                'createdAt' => $n->getCreatedAt()?->format(\DateTimeInterface::ATOM),
                'relatedOrderId' => $n->getRelatedOrderId(),
                'relatedPackageId' => $n->getRelatedPackageId(),
            ];
        }, $notifications);

        return new JsonResponse([
            'notifications' => $data,
            'unreadCount' => $unreadCount,
        ]);
    }

    #[Route('/{id}/read', name: 'mark_read', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function markRead(int $id, EntityManagerInterface $em): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Unauthorized'], Response::HTTP_UNAUTHORIZED);
        }

        $notification = $em->getRepository(Notification::class)->find($id);
        if (!$notification || $notification->getUser()?->getId() !== $user->getId()) {
            return new JsonResponse(['error' => 'Notification not found'], Response::HTTP_NOT_FOUND);
        }

        $notification->setIsRead(true);
        $em->flush();

        return new JsonResponse(['success' => true]);
    }

    #[Route('/read-all', name: 'mark_all_read', methods: ['POST'])]
    public function markAllRead(EntityManagerInterface $em): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Unauthorized'], Response::HTTP_UNAUTHORIZED);
        }

        $repo = $em->getRepository(Notification::class);
        $unread = $repo->findBy(['user' => $user, 'isRead' => false]);

        foreach ($unread as $n) {
            $n->setIsRead(true);
        }
        $em->flush();

        return new JsonResponse(['success' => true, 'markedCount' => count($unread)]);
    }

    #[Route('/{id}', name: 'delete', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function delete(int $id, EntityManagerInterface $em): JsonResponse
    {
        /** @var User|null $user */
        $user = $this->getUser();
        if (!$user) {
            return new JsonResponse(['error' => 'Unauthorized'], Response::HTTP_UNAUTHORIZED);
        }

        $notification = $em->getRepository(Notification::class)->find($id);
        if (!$notification || $notification->getUser()?->getId() !== $user->getId()) {
            return new JsonResponse(['error' => 'Notification not found'], Response::HTTP_NOT_FOUND);
        }

        $em->remove($notification);
        $em->flush();

        return new JsonResponse(['success' => true]);
    }
}

