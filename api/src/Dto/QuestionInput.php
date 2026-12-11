<?php

namespace App\Dto;

use App\Entity\Question;
use Symfony\Component\Validator\Constraints as Assert;

final class QuestionInput
{
    #[Assert\Choice(choices: Question::TYPES)]
    public string $type = 'qcm';

    #[Assert\NotBlank]
    #[Assert\Length(max: 300)]
    public string $text = '';

    /** @var string[] */
    #[Assert\Count(max: 8)]
    #[Assert\All([new Assert\NotBlank(), new Assert\Length(max: 100)])]
    public array $options = [];
}
