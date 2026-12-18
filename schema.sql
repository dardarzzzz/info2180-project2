CREATE DATABASE IF NOT EXISTS dolphin_crm
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dolphin_crm;

DROP TABLE IF EXISTS notes;
DROP TABLE IF EXISTS contacts;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  firstname  VARCHAR(50)  NOT NULL,
  lastname   VARCHAR(50)  NOT NULL,
  password   VARCHAR(255) NOT NULL,
  email      VARCHAR(100) NOT NULL UNIQUE,
  role       VARCHAR(20)  NOT NULL DEFAULT 'Member',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE contacts (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(10)  NOT NULL,
  firstname   VARCHAR(50)  NOT NULL,
  lastname    VARCHAR(50)  NOT NULL,
  email       VARCHAR(100) NOT NULL,
  telephone   VARCHAR(25)  NOT NULL,
  company     VARCHAR(100) NOT NULL,
  type        VARCHAR(20)  NOT NULL,
  assigned_to INT          NOT NULL,
  created_by  INT          NOT NULL,
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  CONSTRAINT fk_contacts_assigned FOREIGN KEY (assigned_to) REFERENCES users(id),
  CONSTRAINT fk_contacts_creator  FOREIGN KEY (created_by)  REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE notes (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  contact_id INT      NOT NULL,
  comment    TEXT     NOT NULL,
  created_by INT      NOT NULL,
  created_at DATETIME NOT NULL,
  CONSTRAINT fk_notes_contact FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

INSERT INTO users (firstname, lastname, password, email, role, created_at)
VALUES (
  'Admin',
  'User',
  '$2y$10$/c/eKlNKeg5qrYQgm0BI/uuy0KYBhHNqYFfNbD2vPERy2K5vMKYca',
  'admin@project2.com',
  'Admin',
  NOW()
);
