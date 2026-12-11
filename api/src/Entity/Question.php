<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
class Question
{
    public const TYPES = ['qcm', 'poll', 'wordcloud', 'open'];
    public const STATUSES = ['closed', 'open', 'results'];

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne(inversedBy: 'questions')]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private LiveSession $liveSession;

    #[ORM\Column(length: 20)]
    private string $type = 'qcm';

    #[ORM\Column(length: 300)]
    private string $text = '';

    /** @var list<string> */
    #[ORM\Column(type: 'json')]
    private array $options = [];

    #[ORM\Column]
    private int $position = 1;

    #[ORM\Column(length: 10)]
    private string $status = 'closed';

    public function __construct(LiveSession $liveSession)
    {
        $this->liveSession = $liveSession;
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getLiveSession(): LiveSession
    {
        return $this->liveSession;
    }

    public function getType(): string
    {
        return $this->type;
    }

    public function setType(string $type): static
    {
        $this->type = $type;

        return $this;
    }

    public function getText(): string
    {
        return $this->text;
    }

    public function setText(string $text): static
    {
        $this->text = $text;

        return $this;
    }

    /** @return list<string> */
    public function getOptions(): array
    {
        return $this->options;
    }

    /** @param list<string> $options */
    public function setOptions(array $options): static
    {
        $this->options = array_values($options);

        return $this;
    }

    public function getPosition(): int
    {
        return $this->position;
    }

    public function setPosition(int $position): static
    {
        $this->position = $position;

        return $this;
    }

    public function getStatus(): string
    {
        return $this->status;
    }

    public function setStatus(string $status): static
    {
        $this->status = $status;

        return $this;
    }

    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'sessionId' => $this->liveSession->getId(),
            'type' => $this->type,
            'text' => $this->text,
            'options' => $this->options,
            'position' => $this->position,
            'status' => $this->status,
        ];
    }
}
