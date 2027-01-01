-- =============================================================================
-- Gurilai MVP — MariaDB Schema (Compatible with WAMP MariaDB 10.6+ / MySQL 8+)
-- Character Set: utf8mb4 / Collation: utf8mb4_unicode_ci (Full Persian + Emoji)
-- Engine: InnoDB (ACID transactions for anti-abuse token accounting)
-- Designed for 200+ concurrent initial users with hot-path composite indexes
-- NO Redis required — OTP, sessions, and rate limits live cleanly in MariaDB.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `gurilai_mvp`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `gurilai_mvp`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- -----------------------------------------------------------------------------
-- 1. USERS (Minimal identity: phone acts as canonical username)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `phone` VARCHAR(15) NOT NULL COMMENT 'Canonical Iranian mobile username, e.g. 09123456789',
  `name` VARCHAR(120) NOT NULL DEFAULT '',
  `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  `admin_password_hash` VARCHAR(255) NULL DEFAULT NULL COMMENT 'scrypt hash required for role=admin accounts',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `last_login_at` DATETIME(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  KEY `idx_users_role_active` (`role`, `is_active`),
  KEY `idx_users_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. KAVENEGAR OTP CODES (Hashed, single-use, TTL + attempt limit)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `otp_codes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `phone` VARCHAR(15) NOT NULL,
  `code_hash` CHAR(64) NOT NULL COMMENT 'HMAC-SHA256 hash of OTP code',
  `purpose` ENUM('login', 'admin_verify') NOT NULL DEFAULT 'login',
  `attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `max_attempts` TINYINT UNSIGNED NOT NULL DEFAULT 5,
  `request_ip` VARCHAR(45) NOT NULL DEFAULT '',
  `expires_at` DATETIME(3) NOT NULL,
  `consumed_at` DATETIME(3) NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_otp_phone_active` (`phone`, `purpose`, `consumed_at`, `expires_at`),
  KEY `idx_otp_expires_at` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. SERVER-SIDE SESSIONS (SHA-256 token hash; instant admin revocation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `user_agent` VARCHAR(255) NULL DEFAULT NULL,
  `ip_address` VARCHAR(45) NULL DEFAULT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `revoked_at` DATETIME(3) NULL DEFAULT NULL,
  `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sessions_token_hash` (`token_hash`),
  KEY `idx_sessions_user_active` (`user_id`, `revoked_at`, `expires_at`),
  KEY `idx_sessions_expires_at` (`expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. CHARACTERS (Unified Gurilai Studio character snapshots & versions)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `characters` (
  `id` VARCHAR(120) NOT NULL,
  `name` VARCHAR(140) NOT NULL,
  `category` ENUM('base', 'admin', 'user') NOT NULL DEFAULT 'admin',
  `owner_user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `linked_agent_id` VARCHAR(100) NULL DEFAULT NULL,
  `is_public` TINYINT(1) NOT NULL DEFAULT 0,
  `version` INT UNSIGNED NOT NULL DEFAULT 1,
  `snapshot_json` LONGTEXT NOT NULL,
  `assets_json` LONGTEXT NULL DEFAULT NULL,
  `motion_history_json` LONGTEXT NULL DEFAULT NULL,
  `thumbnail_data_url` MEDIUMTEXT NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_characters_category_public` (`category`, `is_public`),
  KEY `idx_characters_owner` (`owner_user_id`),
  KEY `idx_characters_linked_agent` (`linked_agent_id`),
  CONSTRAINT `fk_characters_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. AGENTS (DB-driven assistant roles, prompts, outfits, personality)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `agents` (
  `id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `profession` VARCHAR(60) NOT NULL DEFAULT 'general',
  `tagline` VARCHAR(160) NOT NULL DEFAULT '',
  `greeting` TEXT NOT NULL,
  `system_prompt` MEDIUMTEXT NOT NULL,
  `outfit` VARCHAR(60) NOT NULL DEFAULT 'none',
  `accessories_json` TEXT NOT NULL,
  `personality_json` TEXT NOT NULL,
  `allowed_animations_json` TEXT NOT NULL,
  `linked_character_id` VARCHAR(120) NULL DEFAULT NULL,
  `model_override` VARCHAR(80) NULL DEFAULT NULL,
  `is_preset` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_agents_active_sort` (`is_active`, `sort_order`),
  KEY `idx_agents_profession` (`profession`),
  CONSTRAINT `fk_agents_character` FOREIGN KEY (`linked_character_id`) REFERENCES `characters` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_agents_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. CONVERSATIONS & MESSAGES (100% persisted in MariaDB)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `conversations` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `agent_id` VARCHAR(100) NOT NULL,
  `title` VARCHAR(180) NOT NULL DEFAULT 'گفتگوی جدید',
  `message_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_cost_usd` DECIMAL(12, 6) NOT NULL DEFAULT 0.000000,
  `is_archived` TINYINT(1) NOT NULL DEFAULT 0,
  `last_message_at` DATETIME(3) NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_conv_user_updated` (`user_id`, `is_archived`, `updated_at`),
  KEY `idx_conv_agent` (`agent_id`),
  CONSTRAINT `fk_conv_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_conv_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `conversation_id` VARCHAR(64) NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `agent_id` VARCHAR(100) NOT NULL,
  `request_id` VARCHAR(80) NULL DEFAULT NULL COMMENT 'Idempotency key preventing duplicate billing',
  `role` ENUM('user', 'assistant', 'system') NOT NULL,
  `content` MEDIUMTEXT NOT NULL,
  `emotion` VARCHAR(40) NULL DEFAULT NULL,
  `animation` VARCHAR(60) NULL DEFAULT NULL,
  `intensity` DECIMAL(4, 3) NULL DEFAULT NULL,
  `provider` VARCHAR(32) NULL DEFAULT NULL,
  `model` VARCHAR(80) NULL DEFAULT NULL,
  `prompt_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `completion_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `cost_usd` DECIMAL(12, 6) NOT NULL DEFAULT 0.000000,
  `latency_ms` INT UNSIGNED NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_messages_request_role` (`request_id`, `role`),
  KEY `idx_messages_conv_created` (`conversation_id`, `created_at`),
  KEY `idx_messages_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_messages_conv` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_messages_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. ANTI-ABUSE TOKEN WALLET & IMMUTABLE LEDGER
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_token_wallets` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `total_quota` BIGINT NOT NULL DEFAULT 50000 COMMENT 'Total lifetime/current granted token pool',
  `used_tokens` BIGINT NOT NULL DEFAULT 0,
  `reserved_tokens` BIGINT NOT NULL DEFAULT 0 COMMENT 'Held in-flight during active AI requests',
  `daily_limit` INT UNSIGNED NOT NULL DEFAULT 10000,
  `daily_used` INT UNSIGNED NOT NULL DEFAULT 0,
  `daily_reset_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `monthly_limit` INT UNSIGNED NOT NULL DEFAULT 100000,
  `monthly_used` INT UNSIGNED NOT NULL DEFAULT 0,
  `monthly_reset_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `is_frozen` TINYINT(1) NOT NULL DEFAULT 0,
  `frozen_reason` VARCHAR(255) NULL DEFAULT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_id`),
  KEY `idx_wallets_frozen` (`is_frozen`),
  CONSTRAINT `fk_wallet_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `token_transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `tx_type` ENUM('grant', 'reserve', 'commit', 'refund', 'admin_adjust') NOT NULL,
  `amount` BIGINT NOT NULL COMMENT 'Positive adds available balance; negative reserves/consumes',
  `available_after` BIGINT NOT NULL,
  `request_id` VARCHAR(80) NULL DEFAULT NULL,
  `conversation_id` VARCHAR(64) NULL DEFAULT NULL,
  `provider` VARCHAR(32) NULL DEFAULT NULL,
  `model` VARCHAR(80) NULL DEFAULT NULL,
  `cost_usd` DECIMAL(12, 6) NOT NULL DEFAULT 0.000000,
  `note` VARCHAR(255) NULL DEFAULT NULL,
  `created_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_tx_user_created` (`user_id`, `created_at`),
  KEY `idx_tx_request` (`request_id`),
  KEY `idx_tx_type_created` (`tx_type`, `created_at`),
  CONSTRAINT `fk_tx_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. DB-BACKED RATE LIMITING (No Redis required!)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `rate_limits` (
  `bucket_key` VARCHAR(160) NOT NULL COMMENT 'e.g. otp:ip:1.2.3.4 or chat:user:42',
  `window_start` DATETIME NOT NULL,
  `hit_count` INT UNSIGNED NOT NULL DEFAULT 1,
  `expires_at` DATETIME NOT NULL,
  PRIMARY KEY (`bucket_key`, `window_start`),
  KEY `idx_rate_limits_expires_at` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. AI GATEWAY AUDIT LOGS (Every outbound OpenAI/Gemini call tracked)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ai_gateway_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `request_id` VARCHAR(80) NOT NULL,
  `user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `agent_id` VARCHAR(100) NULL DEFAULT NULL,
  `endpoint` VARCHAR(80) NOT NULL,
  `provider` VARCHAR(32) NOT NULL,
  `model` VARCHAR(80) NOT NULL,
  `status` ENUM('ok', 'blocked', 'rate_limited', 'error', 'timeout') NOT NULL,
  `http_status` SMALLINT UNSIGNED NOT NULL DEFAULT 200,
  `prompt_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `completion_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_tokens` INT UNSIGNED NOT NULL DEFAULT 0,
  `cost_usd` DECIMAL(12, 6) NOT NULL DEFAULT 0.000000,
  `latency_ms` INT UNSIGNED NOT NULL DEFAULT 0,
  `error_code` VARCHAR(80) NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gw_logs_req_id` (`request_id`),
  KEY `idx_gw_logs_user_created` (`user_id`, `created_at`),
  KEY `idx_gw_logs_status_created` (`status`, `created_at`),
  KEY `idx_gw_logs_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 10. SYSTEM SETTINGS (Managed dynamically from Admin Panel)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `system_settings` (
  `setting_key` VARCHAR(80) NOT NULL,
  `setting_value` TEXT NOT NULL,
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `updated_by` BIGINT UNSIGNED NULL DEFAULT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 11. ADMIN AUDIT LOGS (Immutable record of every privileged mutation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `admin_audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `action` VARCHAR(100) NOT NULL,
  `target_type` VARCHAR(60) NOT NULL,
  `target_id` VARCHAR(120) NULL DEFAULT NULL,
  `details_json` TEXT NULL DEFAULT NULL,
  `ip_address` VARCHAR(45) NULL DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_audit_admin_created` (`admin_user_id`, `created_at`),
  KEY `idx_audit_action_created` (`action`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 12. USER PREFERENCES (Replaces browser localStorage across all UIs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_preferences` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `theme_mode` ENUM('auto', 'morning', 'noon', 'afternoon', 'night') NOT NULL DEFAULT 'auto',
  `island_volume` DECIMAL(4, 3) NOT NULL DEFAULT 1.000,
  `active_agent_id` VARCHAR(100) NULL DEFAULT NULL,
  `room_agent_ids_json` TEXT NULL DEFAULT NULL,
  `studio_settings_json` TEXT NULL DEFAULT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_prefs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

