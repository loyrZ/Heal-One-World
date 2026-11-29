"use strict";

const { randomBytes } = require("node:crypto");
const db = require("../conf/database");

async function migrateBlogPublicIds() {
    const [columns] = await db.query("SHOW COLUMNS FROM blog_posts WHERE Field = 'public_id'");
    if (columns.length === 0) {
        await db.query(
            `ALTER TABLE blog_posts
             ADD COLUMN public_id CHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
             ADD UNIQUE KEY uq_blog_public_id (public_id)`
        );
    }

    // The null guard preserves previously issued links if a migration is retried.
    let updated = 0;
    while (true) {
        const [batch] = await db.query(
            "SELECT id FROM blog_posts WHERE public_id IS NULL ORDER BY id LIMIT 100"
        );
        if (batch.length === 0) break;

        for (const { id } of batch) {
            const [result] = await db.execute(
                "UPDATE blog_posts SET public_id = ?, updated_at = updated_at WHERE id = ? AND public_id IS NULL",
                [randomBytes(12).toString("base64url"), id]
            );
            updated += result.affectedRows;
        }
    }

    console.log(`Blog links ready. Assigned public IDs to ${updated} posts.`);
}

migrateBlogPublicIds()
    .catch(error => {
        console.error("Blog public ID migration failed:", error.code || error.message);
        process.exitCode = 1;
    })
    .finally(() => db.end());
