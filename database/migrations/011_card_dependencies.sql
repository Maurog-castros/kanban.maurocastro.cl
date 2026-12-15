-- Dependencias fin→inicio de la vista Gantt: card_id no debería empezar antes de que depends_on termine.
CREATE TABLE IF NOT EXISTS card_dependencies (
 card_id CHAR(36) NOT NULL,
 depends_on CHAR(36) NOT NULL,
 created_by BIGINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(card_id,depends_on),
 INDEX card_dependencies_depends_on_index (depends_on),
 CHECK (card_id <> depends_on),
 FOREIGN KEY(card_id) REFERENCES cards(id) ON DELETE CASCADE,
 FOREIGN KEY(depends_on) REFERENCES cards(id) ON DELETE CASCADE,
 FOREIGN KEY(created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
