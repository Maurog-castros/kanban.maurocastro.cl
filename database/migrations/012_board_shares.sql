-- Link público de solo lectura (vista Gantt). Un link activo por tablero; solo se guarda el hash del token.
CREATE TABLE IF NOT EXISTS board_shares (
 board_id BIGINT UNSIGNED PRIMARY KEY,
 token_hash CHAR(64) NOT NULL,
 created_by BIGINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY board_shares_token_unique (token_hash),
 FOREIGN KEY(board_id) REFERENCES boards(id) ON DELETE CASCADE,
 FOREIGN KEY(created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
