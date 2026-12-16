CREATE TABLE IF NOT EXISTS agent_mail_requests (
  id CHAR(36) PRIMARY KEY,
  board_id BIGINT UNSIGNED NOT NULL,
  owner_id BIGINT UNSIGNED NOT NULL,
  agent_id BIGINT UNSIGNED NOT NULL,
  company VARCHAR(100) NOT NULL,
  after_ts BIGINT UNSIGNED NOT NULL,
  before_ts BIGINT UNSIGNED NOT NULL,
  message_id VARCHAR(100) NULL,
  receipt TEXT NULL,
  finished_at DATETIME NULL,
  UNIQUE KEY once_per_message (board_id,owner_id,message_id),
  INDEX (board_id,owner_id,agent_id),
  FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id) REFERENCES users(id),
  FOREIGN KEY (agent_id) REFERENCES agent_accounts(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
