CREATE TABLE IF NOT EXISTS board_lists (
 id CHAR(36) PRIMARY KEY,
 board_id BIGINT UNSIGNED NOT NULL,
 title VARCHAR(160) NOT NULL,
 position INT UNSIGNED NOT NULL,
 archived_at DATETIME NULL,
 INDEX(board_id,archived_at,position),
 FOREIGN KEY(board_id) REFERENCES boards(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cards (
 id CHAR(36) PRIMARY KEY,
 list_id CHAR(36) NOT NULL,
 title VARCHAR(255) NOT NULL,
 description TEXT NOT NULL,
 due_date DATE NULL,
 completed BOOLEAN NOT NULL DEFAULT FALSE,
 position INT UNSIGNED NOT NULL,
 archived_at DATETIME NULL,
 INDEX(list_id,archived_at,position),
 FOREIGN KEY(list_id) REFERENCES board_lists(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
