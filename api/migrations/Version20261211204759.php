<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261211204759 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE live_session (id INT AUTO_INCREMENT NOT NULL, title VARCHAR(150) NOT NULL, code VARCHAR(6) NOT NULL, status VARCHAR(10) NOT NULL, created_at DATETIME NOT NULL, owner_id INT NOT NULL, UNIQUE INDEX UNIQ_LIVE_SESSION_CODE (code), INDEX IDX_519995AF7E3C61F9 (owner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE question (id INT AUTO_INCREMENT NOT NULL, type VARCHAR(20) NOT NULL, text VARCHAR(300) NOT NULL, options JSON NOT NULL, position INT NOT NULL, status VARCHAR(10) NOT NULL, live_session_id INT NOT NULL, INDEX IDX_B6F7494E31808A83 (live_session_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE `user` (id INT AUTO_INCREMENT NOT NULL, email VARCHAR(180) NOT NULL, name VARCHAR(100) NOT NULL, roles JSON NOT NULL, password VARCHAR(255) NOT NULL, UNIQUE INDEX UNIQ_USER_EMAIL (email), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE live_session ADD CONSTRAINT FK_519995AF7E3C61F9 FOREIGN KEY (owner_id) REFERENCES `user` (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE question ADD CONSTRAINT FK_B6F7494E31808A83 FOREIGN KEY (live_session_id) REFERENCES live_session (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE live_session DROP FOREIGN KEY FK_519995AF7E3C61F9');
        $this->addSql('ALTER TABLE question DROP FOREIGN KEY FK_B6F7494E31808A83');
        $this->addSql('DROP TABLE live_session');
        $this->addSql('DROP TABLE question');
        $this->addSql('DROP TABLE `user`');
    }
}
