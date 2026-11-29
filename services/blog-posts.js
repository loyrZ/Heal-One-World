"use strict";

const { randomBytes } = require("node:crypto");
const db = require("../conf/database");

const EDITOR_FIELDS = `
    id, title, summary, content, cover_image_url AS coverImageUrl, revision, status,
    review_feedback AS reviewFeedback,
    created_at AS createdAt, updated_at AS updatedAt,
    submitted_at AS submittedAt, reviewed_at AS reviewedAt,
    published_at AS publishedAt
`;

const PUBLISH_FIELDS = `
    status = 'approved', review_feedback = NULL, reviewer_id = ?,
    reviewed_at = CURRENT_TIMESTAMP, published_at = CURRENT_TIMESTAMP,
    published_title = title, published_summary = summary, published_content = content,
    published_cover_image_url = cover_image_url
`;

async function listOwnPosts(authorId) {
    const [rows] = await db.execute(
        `SELECT ${EDITOR_FIELDS}
         FROM blog_posts WHERE author_id = ? ORDER BY updated_at DESC, id DESC`,
        [authorId]
    );
    return rows;
}

async function createPost(authorId, { title, summary, content, coverImageUrl = null }) {
    const [result] = await db.execute(
        "INSERT INTO blog_posts (author_id, title, summary, content, public_id, cover_image_url) VALUES (?, ?, ?, ?, ?, ?)",
        [authorId, title, summary, content, randomBytes(12).toString("base64url"), coverImageUrl]
    );
    return { id: result.insertId, status: "draft" };
}

async function unchangedReason(id, authorId) {
    const [rows] = authorId === undefined
        ? await db.execute("SELECT id FROM blog_posts WHERE id = ?", [id])
        : await db.execute("SELECT id FROM blog_posts WHERE id = ? AND author_id = ?", [id, authorId]);

    return rows.length ? "conflict" : "missing";
}

async function saveOwnPost(id, authorId, { title, summary, content, coverImageUrl }) {
    const [result] = await db.execute(
        `UPDATE blog_posts
         SET title = ?, summary = ?, content = ?,
             cover_image_url = IF(?, ?, cover_image_url), revision = revision + 1,
             status = 'draft', submitted_at = NULL
         WHERE id = ? AND author_id = ? AND status <> 'pending'`,
        [title, summary, content, coverImageUrl !== undefined, coverImageUrl ?? null, id, authorId]
    );
    return result.affectedRows ? "saved" : unchangedReason(id, authorId);
}

async function submitOwnPost(id, authorId, isAdministrator) {
    const fields = isAdministrator ? PUBLISH_FIELDS : "status = 'pending'";
    const params = isAdministrator ? [authorId, id, authorId] : [id, authorId];
    const [result] = await db.execute(
        `UPDATE blog_posts
         SET ${fields}, submitted_at = CURRENT_TIMESTAMP
         WHERE id = ? AND author_id = ? AND status = 'draft'`,
        params
    );
    return result.affectedRows ? "saved" : unchangedReason(id, authorId);
}

async function listAdminPosts() {
    const [rows] = await db.execute(
        `SELECT post.id, post.revision, post.status,
                CASE WHEN post.status = 'draft' THEN post.published_title ELSE post.title END AS title,
                CASE WHEN post.status = 'draft' THEN post.published_summary ELSE post.summary END AS summary,
                CASE WHEN post.status = 'draft' THEN post.published_content ELSE post.content END AS content,
                CASE WHEN post.status = 'draft'
                    THEN post.published_cover_image_url ELSE post.cover_image_url END AS coverImageUrl,
                post.submitted_at AS submittedAt, post.reviewed_at AS reviewedAt,
                post.published_at AS publishedAt, post.review_feedback AS reviewFeedback,
                author.name AS authorName, reviewer.name AS reviewerName
         FROM blog_posts AS post
         JOIN users AS author ON author.id_pk = post.author_id
         LEFT JOIN users AS reviewer ON reviewer.id_pk = post.reviewer_id
         WHERE post.status <> 'draft' OR post.published_at IS NOT NULL
         ORDER BY (post.status = 'pending') DESC, post.submitted_at DESC, post.id DESC`
    );
    return rows;
}

async function listPublishedPosts() {
    const [rows] = await db.execute(
        `SELECT public_id AS publicId, published_title AS title, published_summary AS summary,
                published_cover_image_url AS coverImageUrl, published_at AS publishedAt
         FROM blog_posts
         WHERE published_at IS NOT NULL AND public_id IS NOT NULL
         ORDER BY published_at DESC, id DESC`
    );
    return rows;
}

async function getPublishedPost(publicId) {
    const [rows] = await db.execute(
        `SELECT post.public_id AS publicId, post.published_title AS title, post.published_summary AS summary,
                post.published_content AS content, post.published_cover_image_url AS coverImageUrl,
                post.published_at AS publishedAt,
                author.name AS authorName,
                CASE
                    WHEN author_permissions.admin = 1 THEN 'Administrator'
                    WHEN author_permissions.instructor = 1 THEN 'Instructor'
                    WHEN author_permissions.volunteer = 1 THEN 'Volunteer'
                    ELSE 'Contributor'
                END AS authorRole
         FROM blog_posts AS post
         JOIN users AS author ON author.id_pk = post.author_id
         LEFT JOIN permission AS author_permissions ON author_permissions.id_fk = author.id_pk
         WHERE post.public_id = ? AND post.published_at IS NOT NULL`,
        [publicId]
    );
    return rows[0] ?? null;
}

async function reviewPost(id, reviewerId, { revision, decision, feedback }) {
    // Copy the reviewed revision in the same write that changes its status.
    const query = decision === "approve"
        ? `UPDATE blog_posts
           SET ${PUBLISH_FIELDS}
           WHERE id = ? AND status = 'pending' AND revision = ?`
        : `UPDATE blog_posts
           SET status = 'rejected', review_feedback = ?, reviewer_id = ?, reviewed_at = CURRENT_TIMESTAMP
           WHERE id = ? AND status = 'pending' AND revision = ?`;

    const params = decision === "approve"
        ? [reviewerId, id, revision]
        : [feedback, reviewerId, id, revision];

    const [result] = await db.execute(query, params);
    return result.affectedRows ? "saved" : unchangedReason(id);
}

async function unpublishPost(id) {
    const [result] = await db.execute(
        `UPDATE blog_posts
         SET published_at = NULL, published_title = NULL,
             published_summary = NULL, published_content = NULL, published_cover_image_url = NULL
         WHERE id = ? AND published_at IS NOT NULL`,
        [id]
    );
    return result.affectedRows ? "saved" : unchangedReason(id);
}

async function deletePost(id) {
    const [result] = await db.execute("DELETE FROM blog_posts WHERE id = ?", [id]);
    return result.affectedRows ? "saved" : "missing";
}

module.exports = {
    listOwnPosts,
    createPost,
    saveOwnPost,
    submitOwnPost,
    listAdminPosts,
    listPublishedPosts,
    getPublishedPost,
    reviewPost,
    unpublishPost,
    deletePost
};
