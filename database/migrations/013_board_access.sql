ALTER TABLE boards MODIFY visibility ENUM('private','workspace','public') NOT NULL DEFAULT 'private';
ALTER TABLE board_members MODIFY role ENUM('owner','editor','viewer','admin') NOT NULL DEFAULT 'editor';
