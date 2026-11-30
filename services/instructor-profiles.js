"use strict";

const db = require("../conf/database");

const STATUSES = ["pending_review", "approved", "rejected"];
const MAX_REVIEW_FEEDBACK_LENGTH = 2000;
const MAX_REQUEST_ID_LENGTH = 36;

function isValidHttpUrl(value) {
    if (!value || typeof value !== "string") return false;
    try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

function serviceError(status, message, extra = {}) {
    const error = new Error(message);
    error.status = status;
    Object.assign(error, extra);
    return error;
}

const SELECT_PUBLIC_PROFILES = `
    SELECT
        ip.id_pk,
        u.name AS instructor_name,
        ip.biography,
        ip.profile_image_url,
        ip.offerings,
        ip.updated_at
    FROM instructor_profiles ip
    JOIN users u ON u.id_pk = ip.user_id
    JOIN permission p ON p.id_fk = ip.user_id`;

const SELECT_SUBMISSION_WITH_DETAILS = `
    SELECT
        ips.id_pk,
        ips.user_id,
        u.name AS instructor_name,
        u.email AS instructor_email,
        ips.biography,
        ips.profile_image_url,
        ips.offerings,
        ips.status,
        ips.request_id,
        ips.review_reason,
        ips.reviewed_by,
        ips.reviewed_at,
        reviewer.name AS reviewer_name,
        ips.created_at,
        (
            SELECT newer.id_pk
            FROM instructor_profile_submissions newer
            WHERE newer.user_id = ips.user_id
              AND (
                  newer.created_at > ips.created_at
                  OR (newer.created_at = ips.created_at AND newer.id_pk > ips.id_pk)
              )
            ORDER BY newer.created_at DESC, newer.id_pk DESC
            LIMIT 1
        ) AS latest_submission_id
    FROM instructor_profile_submissions ips
    JOIN users u ON u.id_pk = ips.user_id
    LEFT JOIN users reviewer ON reviewer.id_pk = ips.reviewed_by`;

function mapProfile(row) {
    if (!row) return null;
    return {
        id: row.id_pk,
        userId: row.user_id,
        biography: row.biography ?? "",
        profileImageUrl: row.profile_image_url ?? "",
        offerings: row.offerings ?? "",
        updatedAt: row.updated_at
    };
}

function mapPublicProfile(row) {
    if (!row) return null;
    const rawImage = (row.profile_image_url ?? "").trim();
    const profileImageUrl = isValidHttpUrl(rawImage) ? rawImage : "";

    return {
        id: row.id_pk,
        name: row.instructor_name || "Heal One World Instructor",
        biography: row.biography ?? "",
        profileImageUrl,
        offerings: row.offerings ?? "",
        updatedAt: row.updated_at ?? null
    };
}

function mapSubmission(row) {
    if (!row) return null;
    const instructorName = row.instructor_name ?? row.applicant_name ?? null;
    const instructorEmail = row.instructor_email ?? row.email ?? null;
    const latestSubmissionId = row.latest_submission_id ?? null;

    return {
        id: row.id_pk,
        userId: row.user_id,
        instructorName,
        instructorEmail,
        applicantName: instructorName,
        applicantEmail: instructorEmail,
        biography: row.biography ?? "",
        profileImageUrl: row.profile_image_url ?? "",
        offerings: row.offerings ?? "",
        status: row.status,
        requestId: row.request_id,
        feedback: row.review_reason ?? null,
        reviewReason: row.review_reason ?? null,
        reviewedById: row.reviewed_by ?? null,
        reviewedBy: row.reviewer_name ?? null,
        reviewedAt: row.reviewed_at ?? null,
        submittedAt: row.created_at,
        isOutdated: Boolean(row.is_outdated ?? latestSubmissionId),
        latestSubmissionId
    };
}

/**
 * Retrieves the approved public profile for a user ID.
 */
async function getApprovedProfile(userId, executor = db) {
    const [rows] = await executor.query(
        `SELECT id_pk, user_id, biography, profile_image_url, offerings, updated_at
         FROM instructor_profiles
         WHERE user_id = ?`,
        [userId]
    );

    return mapProfile(rows[0]);
}

/**
 * Lists approved public profiles for active instructors.
 * Pending and rejected submissions are never included.
 */
async function listPublicProfiles() {
    const [rows] = await db.query(
        `${SELECT_PUBLIC_PROFILES}
         WHERE p.instructor = 1
         ORDER BY u.name ASC, ip.id_pk ASC`
    );

    return rows.map(mapPublicProfile);
}

/**
 * Retrieves one approved public profile by its public profile ID.
 */
async function getPublicProfile(id) {
    const profileId = Number(id);
    if (!Number.isInteger(profileId) || profileId <= 0) {
        return null;
    }

    const [rows] = await db.query(
        `${SELECT_PUBLIC_PROFILES}
         WHERE ip.id_pk = ?
           AND p.instructor = 1`,
        [profileId]
    );

    return mapPublicProfile(rows[0]);
}

/**
 * Retrieves the latest submission for a user ID (any status).
 */
async function getLatestSubmission(userId) {
    const [rows] = await db.query(
        `SELECT
            ips.id_pk,
            ips.user_id,
            ips.biography,
            ips.profile_image_url,
            ips.offerings,
            ips.status,
            ips.request_id,
            ips.review_reason,
            ips.reviewed_by,
            ips.reviewed_at,
            reviewer.name AS reviewer_name,
            ips.created_at
         FROM instructor_profile_submissions ips
         LEFT JOIN users reviewer ON reviewer.id_pk = ips.reviewed_by
         WHERE ips.user_id = ?
         ORDER BY ips.created_at DESC, ips.id_pk DESC
         LIMIT 1`,
        [userId]
    );

    return mapSubmission(rows[0]);
}

/**
 * Lists instructor profile submissions for administrator review.
 */
async function listAdminSubmissions(status) {
    if (status && !STATUSES.includes(status)) {
        throw serviceError(400, "Invalid submission status.");
    }

    const validStatus = status && STATUSES.includes(status) ? status : null;
    const [rows] = await db.query(
        `${SELECT_SUBMISSION_WITH_DETAILS}
         ${validStatus ? "WHERE ips.status = ?" : ""}
         ORDER BY ips.created_at DESC, ips.id_pk DESC`,
        validStatus ? [validStatus] : []
    );

    return rows.map(mapSubmission);
}

/**
 * Retrieves a single submission and the instructor's current approved profile.
 */
async function getAdminSubmission(id) {
    const submissionId = Number(id);
    if (!Number.isInteger(submissionId) || submissionId <= 0) {
        return null;
    }

    const [rows] = await db.query(
        `${SELECT_SUBMISSION_WITH_DETAILS}
         WHERE ips.id_pk = ?`,
        [submissionId]
    );

    if (rows.length === 0) {
        return null;
    }

    const submission = mapSubmission(rows[0]);
    const current = await getApprovedProfile(submission.userId);

    return { submission, current };
}

/**
 * Submits a new profile update for pending review.
 * Ownership is enforced strictly via the server-derived userId.
 */
async function submitProfileUpdate({ userId, biography, profileImageUrl, offerings, requestId }) {
    if (!userId) {
        throw serviceError(400, "User identity is required.");
    }

    if (!requestId || typeof requestId !== "string" || !requestId.trim()) {
        throw serviceError(400, "A request_id is required.");
    }

    if (biography !== undefined && biography !== null && typeof biography !== "string") {
        throw serviceError(400, "Biography must be text.");
    }

    if (offerings !== undefined && offerings !== null && typeof offerings !== "string") {
        throw serviceError(400, "Offerings must be text.");
    }

    if (profileImageUrl !== undefined && profileImageUrl !== null && typeof profileImageUrl !== "string") {
        throw serviceError(400, "Profile image URL must be text.");
    }

    const cleanBio = (biography ?? "").trim();
    const cleanImage = (profileImageUrl ?? "").trim();
    const cleanOfferings = (offerings ?? "").trim();
    const cleanRequestId = requestId.trim();

    if (cleanRequestId.length > MAX_REQUEST_ID_LENGTH) {
        throw serviceError(400, `Request ID must be ${MAX_REQUEST_ID_LENGTH} characters or fewer.`);
    }

    if (cleanBio.length > 5000) {
        throw serviceError(400, "Biography must be 5000 characters or fewer.");
    }

    if (cleanOfferings.length > 2000) {
        throw serviceError(400, "Offerings must be 2000 characters or fewer.");
    }

    if (cleanImage.length > 2048) {
        throw serviceError(400, "Profile image URL must be 2048 characters or fewer.");
    }

    if (cleanImage && !isValidHttpUrl(cleanImage)) {
        throw serviceError(400, "Profile image URL must start with http:// or https://.");
    }

    try {
        const [result] = await db.query(
            `INSERT INTO instructor_profile_submissions
                (user_id, biography, profile_image_url, offerings, status, request_id)
             VALUES (?, ?, ?, ?, 'pending_review', ?)`,
            [userId, cleanBio, cleanImage, cleanOfferings, cleanRequestId]
        );

        const [createdRows] = await db.query(
            `${SELECT_SUBMISSION_WITH_DETAILS}
             WHERE ips.id_pk = ?`,
            [result.insertId]
        );

        const created = mapSubmission(createdRows[0]) || {
            id: result.insertId,
            userId,
            biography: cleanBio,
            profileImageUrl: cleanImage,
            offerings: cleanOfferings,
            status: "pending_review",
            requestId: cleanRequestId,
            feedback: null,
            reviewReason: null,
            reviewedById: null,
            reviewedBy: null,
            reviewedAt: null,
            submittedAt: new Date().toISOString(),
            isOutdated: false,
            latestSubmissionId: null
        };

        return { submission: created, alreadyReceived: false };
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            const [existingRows] = await db.query(
                `${SELECT_SUBMISSION_WITH_DETAILS}
                 WHERE ips.user_id = ? AND ips.request_id = ?`,
                [userId, cleanRequestId]
            );

            if (existingRows.length === 1) {
                return {
                    submission: mapSubmission(existingRows[0]),
                    alreadyReceived: true
                };
            }

            throw serviceError(409, "A different request with this ID already exists.");
        }
        throw error;
    }
}

/**
 * Admin decision handler for instructor profile submissions.
 * When approved, the submission data is written to instructor_profiles (the approved version).
 * When rejected, the existing approved profile is preserved and optional feedback is saved.
 */
async function decideSubmission({ id, decision, feedback, reason, reviewerId }) {
    const submissionId = Number(id);
    if (!Number.isInteger(submissionId) || submissionId <= 0) {
        throw serviceError(404, "Submission not found.");
    }

    const parsedReviewerId = Number(reviewerId);
    if (!Number.isInteger(parsedReviewerId) || parsedReviewerId <= 0) {
        throw serviceError(403, "Reviewer identity is required.");
    }

    if (!["approved", "rejected"].includes(decision)) {
        throw serviceError(400, "Decision must be approved or rejected.");
    }

    const rawFeedback = feedback !== undefined ? feedback : reason;
    if (rawFeedback !== undefined && rawFeedback !== null && typeof rawFeedback !== "string") {
        throw serviceError(400, "Review feedback must be text.");
    }

    const trimmedFeedback = typeof rawFeedback === "string" ? rawFeedback.trim() : "";
    if (trimmedFeedback.length > MAX_REVIEW_FEEDBACK_LENGTH) {
        throw serviceError(
            400,
            `Review feedback must be ${MAX_REVIEW_FEEDBACK_LENGTH} characters or fewer.`
        );
    }

    const normalizedFeedback = trimmedFeedback || null;
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT id_pk, user_id, biography, profile_image_url, offerings, status, created_at
             FROM instructor_profile_submissions
             WHERE id_pk = ?
             FOR UPDATE`,
            [submissionId]
        );

        if (rows.length !== 1) {
            throw serviceError(404, "Submission not found.");
        }

        const submission = rows[0];

        if (submission.status !== "pending_review") {
            throw serviceError(409, "This submission has already been reviewed.", {
                code: "submission_already_reviewed",
                currentStatus: submission.status
            });
        }

        const [newerRows] = await connection.execute(
            `SELECT id_pk
             FROM instructor_profile_submissions
             WHERE user_id = ?
               AND (
                   created_at > ?
                   OR (created_at = ? AND id_pk > ?)
               )
             ORDER BY created_at DESC, id_pk DESC
             LIMIT 1
             FOR UPDATE`,
            [submission.user_id, submission.created_at, submission.created_at, submissionId]
        );

        if (newerRows.length > 0) {
            throw serviceError(
                409,
                "This submission is outdated because a newer submission exists.",
                {
                    code: "submission_outdated",
                    latestSubmissionId: newerRows[0].id_pk
                }
            );
        }

        const [updated] = await connection.execute(
            `UPDATE instructor_profile_submissions
             SET status = ?,
                 review_reason = ?,
                 reviewed_by = ?,
                 reviewed_at = CURRENT_TIMESTAMP
             WHERE id_pk = ? AND status = 'pending_review'`,
            [
                decision,
                normalizedFeedback,
                parsedReviewerId,
                submissionId
            ]
        );

        if (updated.affectedRows !== 1) {
            throw serviceError(409, "This submission has already been reviewed.", {
                code: "submission_already_reviewed"
            });
        }

        if (decision === "approved") {
            await connection.execute(
                `INSERT INTO instructor_profiles (user_id, biography, profile_image_url, offerings)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    biography = VALUES(biography),
                    profile_image_url = VALUES(profile_image_url),
                    offerings = VALUES(offerings)`,
                [
                    submission.user_id,
                    submission.biography,
                    submission.profile_image_url,
                    submission.offerings
                ]
            );
        }

        const [savedRows] = await connection.execute(
            `${SELECT_SUBMISSION_WITH_DETAILS}
             WHERE ips.id_pk = ?`,
            [submissionId]
        );
        const savedSubmission = mapSubmission(savedRows[0]);
        const currentProfile = await getApprovedProfile(submission.user_id, connection);

        await connection.commit();

        return {
            id: submissionId,
            decision,
            status: savedSubmission ? savedSubmission.status : decision,
            reviewerId: savedSubmission ? savedSubmission.reviewedById : parsedReviewerId,
            reviewedBy: savedSubmission ? savedSubmission.reviewedBy : null,
            reviewedAt: savedSubmission ? savedSubmission.reviewedAt : null,
            feedback: savedSubmission ? savedSubmission.feedback : normalizedFeedback,
            reviewReason: savedSubmission ? savedSubmission.reviewReason : normalizedFeedback,
            submission: savedSubmission,
            current: currentProfile
        };
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rollbackError) {
            console.error("Failed to roll back instructor submission decision:", rollbackError);
        }
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    STATUSES,
    getApprovedProfile,
    listPublicProfiles,
    getPublicProfile,
    getLatestSubmission,
    listAdminSubmissions,
    getAdminSubmission,
    submitProfileUpdate,
    decideSubmission
};



