CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    google_subject VARCHAR(255) NULL,
    email VARCHAR(320) NOT NULL,
    email_verified_at DATETIME NULL,
    display_name VARCHAR(160) NOT NULL,
    avatar_url VARCHAR(2048) NULL,
    role ENUM('owner', 'member') NOT NULL DEFAULT 'member',
    status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY users_email_unique (email),
    UNIQUE KEY users_google_subject_unique (google_subject),
    KEY users_status_index (status)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
