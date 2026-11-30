-- HOW-560: Link instructor profiles to application accounts.
-- Connect each instructor profile to the stable application user ID (users.id_pk),
-- check instructor access rules, enforce profile ownership on the backend, and
-- keep approved profile data separate from pending profile submissions.

CREATE TABLE IF NOT EXISTS `instructor_profiles` (
    `id_pk` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `biography` TEXT NULL,
    `profile_image_url` VARCHAR(2048) NULL,
    `offerings` TEXT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id_pk`),
    UNIQUE KEY `uq_instructor_profiles_user_id` (`user_id`),
    CONSTRAINT `fk_instructor_profiles_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id_pk`)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `instructor_profile_submissions` (
    `id_pk` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `biography` TEXT NULL,
    `profile_image_url` VARCHAR(2048) NULL,
    `offerings` TEXT NULL,
    `status` ENUM('pending_review', 'approved', 'rejected') NOT NULL DEFAULT 'pending_review',
    `request_id` CHAR(36) NOT NULL,
    `review_reason` TEXT NULL,
    `reviewed_by` INT UNSIGNED NULL,
    `reviewed_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id_pk`),
    UNIQUE KEY `uq_instructor_submissions_request_id` (`request_id`),
    KEY `idx_instructor_submissions_user_id` (`user_id`),
    CONSTRAINT `fk_instructor_submissions_user`
        FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id_pk`)
        ON DELETE CASCADE,
    CONSTRAINT `fk_instructor_submissions_reviewer`
        FOREIGN KEY (`reviewed_by`)
        REFERENCES `users` (`id_pk`)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
