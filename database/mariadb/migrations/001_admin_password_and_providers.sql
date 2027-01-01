-- =============================================================================
-- Migration 001: Admin Password Hash + Character AI Provider Settings
-- Safe to run once on an existing gurilai_mvp database in WAMP phpMyAdmin.
-- =============================================================================

USE `gurilai_mvp`;

ALTER TABLE `users`
  ADD COLUMN `admin_password_hash` VARCHAR(255) NULL DEFAULT NULL
  COMMENT 'scrypt hash required for role=admin accounts'
  AFTER `role`;

INSERT INTO `system_settings` (`setting_key`, `setting_value`, `description`) VALUES
  ('allowed_providers_json', '["openai","gemini"]', 'پروایدرهای فعال هوش مصنوعی'),
  ('character_ai_provider', 'openai', 'پروایدر پیش‌فرض ساخت کاراکتر گوریل (openai یا gemini)'),
  ('character_ai_model', 'gpt-4o-mini', 'مدل پیش‌فرض ساخت کاراکتر گوریل')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`);
