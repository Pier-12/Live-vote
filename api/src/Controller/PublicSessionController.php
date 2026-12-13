<?php

namespace App\Controller;

use App\Entity\LiveSession;
use App\Entity\Question;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Lecture publique d'une session à partir de son code (sans token).
 * Utilisée par le serveur temps réel Node pour charger les questions.
 * Elle n'expose que le nécessaire : pas d'email ni de nom de l'animateur (seulement son id,
 * que Node compare à l'utilisateur authentifié pour savoir qui est l'animateur).
 */
final class PublicSessionController extends AbstractController
{
    #[Route('/api/public/sessions/{code}', requirements: ['code' => '[A-Za-z0-9]{6}'], methods: ['GET'])]
    public function show(string $code, EntityManagerInterface $em): JsonResponse
    {
        $session = $em->getRepository(LiveSession::class)->findOneBy(['code' => strtoupper($code)]);
        if (!$session) {
            return $this->json(['error' => 'Session introuvable'], 404);
        }

        return $this->json([
            'id' => $session->getId(),
            'ownerId' => $session->getOwner()->getId(),
            'code' => $session->getCode(),
            'title' => $session->getTitle(),
            'status' => $session->getStatus(),
            'questions' => array_map(static fn (Question $q) => [
                'id' => $q->getId(),
                'type' => $q->getType(),
                'text' => $q->getText(),
                'options' => $q->getOptions(),
                'position' => $q->getPosition(),
            ], $session->getQuestions()->toArray()),
        ]);
    }
}
