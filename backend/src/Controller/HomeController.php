<?php

namespace App\Controller;

use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class HomeController extends AbstractController
{
    #[Route('/', name: 'app_home')]
    public function index(): Response
    {
        if ($this->isGranted('ROLE_ADMIN')) {
            return $this->render('home/index.html.twig');
        }

        if ($this->isGranted('ROLE_BUSINESS')) {
            $user = $this->getUser();
            if ($user && $user->getBusiness()) {
                return $this->redirectToRoute('app_business_view', ['id' => $user->getBusiness()->getId()]);
            }
            return $this->redirectToRoute('app_package');
        }

        if ($this->isGranted('ROLE_CONSUMER')) {
            return $this->redirectToRoute('app_package');
        }

        return $this->redirectToRoute('app_login');
    }
}
