<?php

namespace App\Controller;

use App\Dto\RegisterInput;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class AuthController extends AbstractController
{
    #[Route('/api/register', methods: ['POST'])]
    public function register(
        #[MapRequestPayload] RegisterInput $input,
        EntityManagerInterface $em,
        UserPasswordHasherInterface $hasher,
    ): JsonResponse {
        $email = mb_strtolower(trim($input->email));

        if ($em->getRepository(User::class)->findOneBy(['email' => $email])) {
            return $this->json(['error' => 'Cet email est déjà utilisé'], 409);
        }

        $user = (new User())->setEmail($email)->setName(trim($input->name));
        $user->setPassword($hasher->hashPassword($user, $input->password));

        $em->persist($user);
        $em->flush();

        return $this->json($user->toArray(), 201);
    }

    /**
     * Cette route sert uniquement à déclarer le chemin : la connexion est interceptée
     * par le firewall "login" (json_login) qui renvoie {"token": "..."}.
     */
    #[Route('/api/login', methods: ['POST'])]
    public function login(): never
    {
        throw new \LogicException('Cette méthode est interceptée par le firewall json_login.');
    }

    #[Route('/api/me', methods: ['GET'])]
    public function me(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json($user->toArray());
    }
}
