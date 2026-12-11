<?php

namespace App\Controller;

use App\Dto\SessionInput;
use App\Entity\LiveSession;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/sessions')]
final class LiveSessionController extends AbstractController
{
    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans O/0/I/1 pour éviter les confusions

    public function __construct(private readonly EntityManagerInterface $em)
    {
    }

    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] User $user): JsonResponse
    {
        $sessions = $this->em->getRepository(LiveSession::class)
            ->findBy(['owner' => $user], ['createdAt' => 'DESC']);

        return $this->json(array_map(static fn (LiveSession $s) => $s->toArray(), $sessions));
    }

    #[Route('', methods: ['POST'])]
    public function create(#[CurrentUser] User $user, #[MapRequestPayload] SessionInput $input): JsonResponse
    {
        $session = new LiveSession($user, trim($input->title), $this->generateCode());
        $this->em->persist($session);
        $this->em->flush();

        return $this->json($session->toArray(), 201);
    }

    #[Route('/{id}', requirements: ['id' => '\d+'], methods: ['GET'])]
    public function show(LiveSession $session, #[CurrentUser] User $user): JsonResponse
    {
        $this->assertOwner($session, $user);

        return $this->json($session->toArray());
    }

    #[Route('/{id}', requirements: ['id' => '\d+'], methods: ['PUT'])]
    public function update(
        LiveSession $session,
        #[CurrentUser] User $user,
        #[MapRequestPayload] SessionInput $input,
    ): JsonResponse {
        $this->assertOwner($session, $user);

        $session->setTitle(trim($input->title));
        if ($input->status !== null) {
            $session->setStatus($input->status);
        }
        $this->em->flush();

        return $this->json($session->toArray());
    }

    #[Route('/{id}', requirements: ['id' => '\d+'], methods: ['DELETE'])]
    public function delete(LiveSession $session, #[CurrentUser] User $user): JsonResponse
    {
        $this->assertOwner($session, $user);

        $this->em->remove($session);
        $this->em->flush();

        return new JsonResponse(null, 204);
    }

    private function assertOwner(LiveSession $session, User $user): void
    {
        if ($session->getOwner()->getId() !== $user->getId()) {
            throw $this->createAccessDeniedException('Cette session ne t\'appartient pas.');
        }
    }

    private function generateCode(): string
    {
        $max = strlen(self::CODE_ALPHABET) - 1;
        $repo = $this->em->getRepository(LiveSession::class);

        for ($try = 0; $try < 20; ++$try) {
            $code = '';
            for ($i = 0; $i < 6; ++$i) {
                $code .= self::CODE_ALPHABET[random_int(0, $max)];
            }
            if (!$repo->findOneBy(['code' => $code])) {
                return $code;
            }
        }

        throw new \RuntimeException('Impossible de générer un code de session unique.');
    }
}
