CREATE TABLE IF NOT EXISTS agent_accounts (
 user_id BIGINT UNSIGNED PRIMARY KEY,
 owner_id BIGINT UNSIGNED NOT NULL,
 key_hash BINARY(32) UNIQUE,
 issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 last_used_at DATETIME NULL,
 revoked_at DATETIME NULL,
 FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS activity_context (
 activity_id BIGINT UNSIGNED PRIMARY KEY,
 source_list CHAR(36) NULL,
 target_list CHAR(36) NOT NULL,
 task_title VARCHAR(255) NOT NULL,
 handoff JSON NULL,
 INDEX(source_list,activity_id),
 INDEX(target_list,activity_id),
 FOREIGN KEY(activity_id) REFERENCES card_activity(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
