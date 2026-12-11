CREATE TABLE IF NOT EXISTS workspaces (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    public_id CHAR(26) NOT NULL,
    owner_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(160) NOT NULL,
    slug VARCHAR(190) NOT NULL,
    logo_color CHAR(7) NOT NULL DEFAULT '#1667d9',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    archived_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY workspaces_public_id_unique (public_id),
    UNIQUE KEY workspaces_slug_unique (slug),
    KEY workspaces_owner_index (owner_id, archived_at),
    CONSTRAINT workspaces_owner_fk FOREIGN KEY (owner_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    role ENUM('owner', 'admin', 'member') NOT NULL DEFAULT 'member',
    joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, user_id),
    KEY workspace_members_user_index (user_id, joined_at),
    CONSTRAINT workspace_members_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces (id),
    CONSTRAINT workspace_members_user_fk FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS boards (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    public_id CHAR(26) NOT NULL,
    workspace_id BIGINT UNSIGNED NOT NULL,
    owner_id BIGINT UNSIGNED NOT NULL,
    slug VARCHAR(190) NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    visibility ENUM('private', 'workspace') NOT NULL DEFAULT 'private',
    background_type ENUM('gradient', 'color', 'image') NOT NULL DEFAULT 'gradient',
    background_value VARCHAR(2048) NOT NULL DEFAULT 'ocean',
    is_template TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    archived_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY boards_public_id_unique (public_id),
    UNIQUE KEY boards_workspace_slug_unique (workspace_id, slug),
    KEY boards_owner_index (owner_id, archived_at),
    KEY boards_workspace_updated_index (workspace_id, archived_at, updated_at),
    CONSTRAINT boards_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces (id),
    CONSTRAINT boards_owner_fk FOREIGN KEY (owner_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS board_members (
    board_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    role ENUM('owner', 'editor', 'viewer') NOT NULL DEFAULT 'editor',
    member_type ENUM('human', 'agent') NOT NULL DEFAULT 'human',
    joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (board_id, user_id),
    KEY board_members_user_index (user_id, joined_at),
    CONSTRAINT board_members_board_fk FOREIGN KEY (board_id) REFERENCES boards (id),
    CONSTRAINT board_members_user_fk FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS board_stars (
    user_id BIGINT UNSIGNED NOT NULL,
    board_id BIGINT UNSIGNED NOT NULL,
    position DECIMAL(20, 10) NOT NULL DEFAULT 1024,
    starred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, board_id),
    KEY board_stars_order_index (user_id, position),
    CONSTRAINT board_stars_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT board_stars_board_fk FOREIGN KEY (board_id) REFERENCES boards (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS board_visits (
    user_id BIGINT UNSIGNED NOT NULL,
    board_id BIGINT UNSIGNED NOT NULL,
    last_viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    visit_count INT UNSIGNED NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, board_id),
    KEY board_visits_recent_index (user_id, last_viewed_at),
    CONSTRAINT board_visits_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT board_visits_board_fk FOREIGN KEY (board_id) REFERENCES boards (id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
