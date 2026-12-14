CREATE TABLE IF NOT EXISTS board_invitations (
    id CHAR(36) NOT NULL,
    board_id BIGINT UNSIGNED NOT NULL,
    email VARCHAR(320) NOT NULL,
    role ENUM('editor', 'viewer') NOT NULL DEFAULT 'editor',
    token_hash CHAR(64) NOT NULL,
    invited_by BIGINT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    accepted_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY board_invitations_token_unique (token_hash),
    KEY board_invitations_board_index (board_id, accepted_at, expires_at),
    KEY board_invitations_email_index (email, accepted_at, expires_at),
    CONSTRAINT board_invitations_board_fk FOREIGN KEY (board_id) REFERENCES boards (id),
    CONSTRAINT board_invitations_inviter_fk FOREIGN KEY (invited_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
