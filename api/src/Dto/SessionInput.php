<?php

namespace App\Dto;

use App\Entity\LiveSession;
use Symfony\Component\Validator\Constraints as Assert;

final class SessionInput
{
    #[Assert\NotBlank]
    #[Assert\Length(max: 150)]
    public string $title = '';

    /** Optionnel : utilisé seulement à la modification (draft, live, ended). */
    #[Assert\Choice(choices: LiveSession::STATUSES)]
    public ?string $status = null;
}
