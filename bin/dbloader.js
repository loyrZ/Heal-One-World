"use strict";
require("dotenv").config();
const mysql = require("mysql2/promise");
const fs = require("node:fs/promises");
const path = require("node:path");

function displayWarningMessage(warning) {
    switch (warning.Code) {
        case 1007:
            console.log(`Skipping Database Creation --> ${warning.Message}`);
            break;
        case 1050:
            console.log(`Skipping Table Creation --> ${warning.Message}`);
            break;
        case 1060:
            console.log(`Skipping Column Add --> ${warning.Message}`);
            break;
        default:
            console.log(`Warning [${warning.Code}]: ${warning.Message}`);
    }
}

async function getConnection() {
    return await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        port: process.env.DB_PORT,
        multipleStatements: true,
    });
}

async function makeDatabase(connection) {
    const [result] = await connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME}\`;`
    );
    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Database!");
    }
}

// Existing databases: run the reviewed migrations in migrations/ once.
// class_name is the title and user_name is the instructor (see docs/class-data.md).
async function makeClassesTable(connection) {
    const [result] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`classes\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            class_name VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
            user_name VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
            description TEXT NULL,
            starts_at DATETIME NULL,
            ends_at DATETIME NULL,
            time_zone VARCHAR(64) NOT NULL DEFAULT 'America/Los_Angeles',
            attendance_format ENUM('in_person', 'virtual', 'hybrid') NOT NULL DEFAULT 'in_person',
            location VARCHAR(255) NULL,
            meeting_link VARCHAR(2048) NULL,
            capacity INT UNSIGNED NULL,
            status ENUM('pending', 'published', 'canceled') NOT NULL DEFAULT 'pending',
            -- HOW-287: who canceled and when. No foreign key here because the
            -- users table is created after this one; migration 003 adds it.
            canceled_at TIMESTAMP NULL DEFAULT NULL,
            canceled_by_fk INT UNSIGNED NULL DEFAULT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id_pk),
            KEY idx_classes_starts_at (starts_at),
            KEY idx_classes_status (status),
            KEY idx_classes_creator_user_id (creator_user_id),
            FOREIGN KEY (creator_user_id) REFERENCES users(id_pk)
                ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Classes Table!");
    }
}

async function makeClassRegistrationsTable(connection) {
    const [result] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`class_registrations\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            class_id INT UNSIGNED NOT NULL,
            user_id INT UNSIGNED NOT NULL,
            phone VARCHAR(30) NULL,
            accessibility_notes TEXT NULL,
            status ENUM('registered', 'cancelled') NOT NULL DEFAULT 'registered',
            registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            cancelled_at TIMESTAMP NULL DEFAULT NULL,
            PRIMARY KEY (id_pk),
            UNIQUE KEY uq_class_registrations_class_user (class_id, user_id),
            KEY idx_class_registrations_class_status (class_id, status),
            KEY idx_class_registrations_user_status (user_id, status),
            CONSTRAINT fk_class_registrations_class
                FOREIGN KEY (class_id) REFERENCES classes(id_pk) ON DELETE CASCADE,
            CONSTRAINT fk_class_registrations_user
                FOREIGN KEY (user_id) REFERENCES users(id_pk) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Class Registrations Table!");
    }
}

async function makeUsersTable(connection) {
    const [result] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`users\` (
        id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        clerk_user_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL,
        password_hash VARCHAR(255) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id_pk),
        UNIQUE KEY uq_users_clerk_user_id (clerk_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Users Table!");
    }
}

async function makePermissionTable(connection) {
    const [result] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`permission\` (
            id_fk INT UNSIGNED NOT NULL,
            instructor boolean not null DEFAULT FALSE,
            staff boolean not null DEFAULT FALSE,
            admin boolean not null DEFAULT FALSE,
            volunteer boolean not null DEFAULT FALSE,
            PRIMARY KEY (id_fk),
            FOREIGN KEY (id_fk) REFERENCES users(id_pk)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created User's Permission Table!");
    }
}

async function makeAnnouncementsTable(connection) {
    const [result] = await connection.query(`
        CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`announcements\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            title VARCHAR(255) NOT NULL,
            message TEXT NOT NULL,
            status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
            visibility ENUM('public') NOT NULL DEFAULT 'public',
            published_at TIMESTAMP NULL DEFAULT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id_pk)
        ) ENGINE=InnoDB
        DEFAULT CHARSET=utf8mb4
        COLLATE=utf8mb4_unicode_ci
    `);

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Announcements Table!");
    }
}

async function makeVolunteerApplicationsTable(connection) {
    const [result] = await connection.query(`
        CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`volunteer_applications\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NOT NULL,
            opportunity VARCHAR(255) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            interests_skills TEXT NOT NULL,
            availability TEXT NOT NULL,
            reason TEXT NOT NULL,
            status ENUM(
                'pending_review',
                'approved',
                'rejected'
            ) NOT NULL DEFAULT 'pending_review',
            request_id CHAR(36) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,

            PRIMARY KEY (id_pk),
            UNIQUE KEY uq_volunteer_request_id (request_id),
            FOREIGN KEY (user_id)
                REFERENCES users(id_pk)
                ON DELETE CASCADE
        ) ENGINE=InnoDB
        DEFAULT CHARSET=utf8mb4
        COLLATE=utf8mb4_unicode_ci
    `);

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Volunteer Applications Table!");
    }
}

async function makeContactSubmissionsTable(connection) {
    const [result] = await connection.query(`
        CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`contact_submissions\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(254) NOT NULL,
            subject VARCHAR(200) NOT NULL,
            message TEXT NOT NULL,
            status ENUM('new', 'in_progress', 'closed') NOT NULL DEFAULT 'new',
            submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id_pk),
            KEY idx_contact_submissions_status_submitted_at (status, submitted_at)
        ) ENGINE=InnoDB
        DEFAULT CHARSET=utf8mb4
        COLLATE=utf8mb4_unicode_ci
    `);

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Contact Submissions Table!");
    }
}

async function makeVolunteerProfilesTable(connection) {
    const [result] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`volunteer_profiles\` (
            clerk_user_id VARCHAR(64) NOT NULL,
            phone VARCHAR(20) NOT NULL DEFAULT '',
            interests VARCHAR(500) NOT NULL DEFAULT '',
            availability VARCHAR(500) NOT NULL DEFAULT '',
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (clerk_user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Volunteer Profiles Table!");
    }
}

async function makeVolunteerApplicationsTable(connection) {
    const [result] = await connection.query(`
        CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`volunteer_applications\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NOT NULL,
            opportunity VARCHAR(255) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            interests_skills TEXT NOT NULL,
            availability TEXT NOT NULL,
            reason TEXT NOT NULL,
            status ENUM(
                'pending_review',
                'approved',
                'rejected'
            ) NOT NULL DEFAULT 'pending_review',
            request_id CHAR(36) NOT NULL,
            review_reason TEXT NULL,
            reviewed_by INT UNSIGNED NULL,
            reviewed_at TIMESTAMP NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,

            PRIMARY KEY (id_pk),
            UNIQUE KEY uq_volunteer_request_id (request_id),
            FOREIGN KEY (user_id)
                REFERENCES users(id_pk)
                ON DELETE CASCADE,
            FOREIGN KEY (reviewed_by)
                REFERENCES users(id_pk)
                ON DELETE SET NULL
        ) ENGINE=InnoDB
        DEFAULT CHARSET=utf8mb4
        COLLATE=utf8mb4_unicode_ci
    `);

    if (result && result.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Volunteer Applications Table!");
    }

    const [columns] = await connection.query(
        `SHOW COLUMNS FROM \`${process.env.DB_NAME}\`.\`volunteer_applications\``
    );
    const existingColumns = new Set(columns.map((column) => column.Field));
    const additions = [
        ["review_reason", "TEXT NULL"],
        ["reviewed_by", "INT UNSIGNED NULL"],
        ["reviewed_at", "TIMESTAMP NULL"]
    ];

    for (const [name, definition] of additions) {
        if (!existingColumns.has(name)) {
            await connection.query(
                `ALTER TABLE \`${process.env.DB_NAME}\`.\`volunteer_applications\`
                 ADD COLUMN \`${name}\` ${definition}`
            );
        }
    }
}

async function makeInstructorProfilesTable(connection) {
    const [resultApproved] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`instructor_profiles\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NOT NULL,
            biography TEXT NULL,
            profile_image_url VARCHAR(2048) NULL,
            offerings TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id_pk),
            UNIQUE KEY uq_instructor_profiles_user_id (user_id),
            FOREIGN KEY (user_id) REFERENCES users(id_pk) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    if (resultApproved && resultApproved.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Instructor Profiles Table!");
    }

    const [resultSubmissions] = await connection.query(
        `CREATE TABLE IF NOT EXISTS \`${process.env.DB_NAME}\`.\`instructor_profile_submissions\` (
            id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NOT NULL,
            biography TEXT NULL,
            profile_image_url VARCHAR(2048) NULL,
            offerings TEXT NULL,
            status ENUM('pending_review', 'approved', 'rejected') NOT NULL DEFAULT 'pending_review',
            request_id CHAR(36) NOT NULL,
            review_reason TEXT NULL,
            reviewed_by INT UNSIGNED NULL,
            reviewed_at TIMESTAMP NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id_pk),
            UNIQUE KEY uq_instructor_submissions_request_id (request_id),
            KEY idx_instructor_submissions_user_id (user_id),
            FOREIGN KEY (user_id) REFERENCES users(id_pk) ON DELETE CASCADE,
            FOREIGN KEY (reviewed_by) REFERENCES users(id_pk) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    if (resultSubmissions && resultSubmissions.warningStatus > 0) {
        const [warningResult] = await connection.query("SHOW WARNINGS");
        displayWarningMessage(warningResult[0]);
    } else {
        console.log("Created Instructor Profile Submissions Table!");
    }
}

(async function main() {
    let connection = null;
    try {
        connection = await getConnection();
        await makeDatabase(connection);
        await connection.query(`USE \`${process.env.DB_NAME}\``);
        await makeUsersTable(connection);
        await makeClassesTable(connection);
        await makeClassRegistrationsTable(connection);
        await connection.query(
            `CREATE TABLE IF NOT EXISTS class_registration_history (
                id_pk INT UNSIGNED NOT NULL AUTO_INCREMENT,
                registration_id_fk INT UNSIGNED NOT NULL,
                action ENUM('removed_by_admin') NOT NULL,
                actor_user_fk INT UNSIGNED NOT NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id_pk),
                KEY idx_registration_history_registration (registration_id_fk),
                FOREIGN KEY (registration_id_fk) REFERENCES class_registrations(id_pk),
                FOREIGN KEY (actor_user_fk) REFERENCES users(id_pk)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
        );
        // Use the same definition for fresh databases and existing installs.
        const blogSchema = await fs.readFile(
            path.join(__dirname, "..", "migrations", "004_blog_posts.sql"),
            "utf8"
        );
        await connection.query(blogSchema);
        await makeVolunteerApplicationsTable(connection);
        await makePermissionTable(connection);
        await makeAnnouncementsTable(connection);
        await makeVolunteerProfilesTable(connection);
        await makeVolunteerApplicationsTable(connection);
        await makeContactSubmissionsTable(connection);
        await makeInstructorProfilesTable(connection);
        await connection.end();
        console.log("\nDatabase build complete.\n");
    } catch (error) {
        console.error(error);
        if (connection != null) await connection.end();
        process.exit(1);
    }
})();
