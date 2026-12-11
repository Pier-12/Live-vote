<?php

namespace App\Controller;

use App\Dto\QuestionInput;
use App\Entity\LiveSession;
use App\Entity\Question;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class QuestionController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em)
    {
    }

    #[Route('/api/sessions/{id}/questions', requirements: ['id' => '\d+'], methods: ['GET'])]
    public function list(LiveSession $session, #[CurrentUser] User $user): JsonResponse
    {
        $this->assertOwner($session, $user);

        return $this->json(array_map(
            static fn (Question $q) => $q->toArray(),
            $session->getQuestions()->toArray(),
        ));
    }

    #[Route('/api/sessions/{id}/questions', requirements: ['id' => '\d+'], methods: ['POST'])]
    public function create(
        LiveSession $session,
        #[CurrentUser] User $user,
        #[MapRequestPayload] QuestionInput $input,
    ): JsonResponse {
        $this->assertOwner($session, $user);

        if ($error = $this->checkOptions($input)) {
            return $error;
        }

        $maxPosition = (int) $this->em
            ->createQuery('SELECT COALESCE(MAX(q.position), 0) FROM App\Entity\Question q WHERE q.liveSession = :s')
            ->setParameter('s', $session)
            ->getSingleScalarResult();

        $question = new Question($session);
        $this->apply($question, $input);
        $question->setPosition($maxPosition + 1);

        $this->em->persist($question);
        $this->em->flush();

        return $this->json($question->toArray(), 201);
    }

    #[Route('/api/questions/{id}', requirements: ['id' => '\d+'], methods: ['PUT'])]
    public function update(
        Question $question,
        #[CurrentUser] User $user,
        #[MapRequestPayload] QuestionInput $input,
    ): JsonResponse {
        $this->assertOwner($question->getLiveSession(), $user);

        if ($error = $this->checkOptions($input)) {
            return $error;
        }

        $this->apply($question, $input);
        $this->em->flush();

        return $this->json($question->toArray());
    }

    #[Route('/api/questions/{id}', requirements: ['id' => '\d+'], methods: ['DELETE'])]
    public function delete(Question $question, #[CurrentUser] User $user): JsonResponse
    {
        $this->assertOwner($question->getLiveSession(), $user);

        $this->em->remove($question);
        $this->em->flush();

        return new JsonResponse(null, 204);
    }

    /** QCM et sondage demandent entre 2 et 8 options ; nuage de mots et question ouverte n'en ont pas. */
    private function checkOptions(QuestionInput $input): ?JsonResponse
    {
        if (in_array($input->type, ['qcm', 'poll'], true) && count($input->options) < 2) {
            return $this->json(['error' => 'Un QCM ou un sondage demande au moins 2 options'], 422);
        }

        return null;
    }

    private function apply(Question $question, QuestionInput $input): void
    {
        $withOptions = in_array($input->type, ['qcm', 'poll'], true);

        $question
            ->setType($input->type)
            ->setText(trim($input->text))
            ->setOptions($withOptions ? array_map('trim', $input->options) : []);
    }

    private function assertOwner(LiveSession $session, User $user): void
    {
        if ($session->getOwner()->getId() !== $user->getId()) {
            throw $this->createAccessDeniedException('Cette session ne t\'appartient pas.');
        }
    }
}
