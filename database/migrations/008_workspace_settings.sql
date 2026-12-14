CREATE TABLE IF NOT EXISTS workspace_settings (
    workspace_id BIGINT UNSIGNED NOT NULL,
    default_invite_role ENUM('editor', 'viewer') NOT NULL DEFAULT 'editor',
    invitation_expiry_days TINYINT UNSIGNED NOT NULL DEFAULT 7,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id),
    CONSTRAINT workspace_settings_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
