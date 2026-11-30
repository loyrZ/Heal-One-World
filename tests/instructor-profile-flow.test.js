"use strict";

// HOW-565: End-to-end API tests for instructor submit -> admin review -> instructor portal & public showcase.
// Uses in-memory database and auth stubs so the shared Railway database is never touched.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const express = require("express");

const root = path.join(__dirname, "..");

function stub(relative, exports) {
    const filename = require.resolve(path.join(root, relative));
    require.cache[filename] = { id: filename, filename, loaded: true, exports };
}

function createFakeDb() {
    const users = new Map([
        [10, { id_pk: 10, name: "Maya Instructor", email: "maya@example.com", instructor: 1 }],
        [11, { id_pk: 11, name: "Jordan Instructor", email: "jordan@example.com", instructor: 1 }],
        [12, { id_pk: 12, name: "Former Instructor", email: "former@example.com", instructor: 0 }],
        [99, { id_pk: 99, name: "Admin Reviewer", email: "admin@example.com", instructor: 0 }]
    ]);

    let approvedProfiles = new Map();
    let submissions = new Map();
    let nextSubmissionId = 1;
    let nextProfileId = 1;
    let clockTick = 0;

    function nextTimestamp() {
        clockTick += 1;
        return new Date(Date.UTC(2026, 10, 25, 12, 0, clockTick)).toISOString();
    }

    function reset() {
        approvedProfiles = new Map([
            [
                12,
                {
                    id_pk: 100,
                    user_id: 12,
                    biography: "Inactive instructor should remain hidden.",
                    profile_image_url: "javascript:alert(1)",
                    offerings: "Hidden",
                    updated_at: "2026-11-01T10:00:00.000Z"
                }
            ]
        ]);
        submissions = new Map();
        nextSubmissionId = 1;
        nextProfileId = 1;
        clockTick = 0;
    }

    function cloneState() {
        return {
            approvedProfiles: new Map([...approvedProfiles.entries()].map(([k, v]) => [k, { ...v }])),
            submissions: new Map([...submissions.entries()].map(([k, v]) => [k, { ...v }]))
        };
    }

    function findLatestNewerId(row) {
        const newer = [...submissions.values()]
            .filter(
                (candidate) =>
                    candidate.user_id === row.user_id &&
                    (candidate.created_at > row.created_at ||
                        (candidate.created_at === row.created_at && candidate.id_pk > row.id_pk))
            )
            .sort((a, b) => b.id_pk - a.id_pk);
        return newer.length > 0 ? newer[0].id_pk : null;
    }

    function decorateSubmission(row) {
        const instructor = users.get(row.user_id) || {};
        const reviewer = row.reviewed_by ? users.get(row.reviewed_by) || {} : {};
        return {
            ...row,
            instructor_name: instructor.name || null,
            instructor_email: instructor.email || null,
            reviewer_name: reviewer.name || null,
            latest_submission_id: findLatestNewerId(row)
        };
    }
    async function runQuery(sql, params = []) {
        if (/JOIN\s+permission\s+p\s+ON\s+p\.id_fk\s*=\s*ip\.user_id/i.test(sql)) {
            if (/WHERE\s+ip\.id_pk\s*=\s*\?/i.test(sql)) {
                const profileId = Number(params[0]);
                const row = [...approvedProfiles.values()].find((p) => p.id_pk === profileId);
                if (!row) return [[]];
                const user = users.get(row.user_id);
                if (!user || user.instructor !== 1) return [[]];
                return [[{ ...row, instructor_name: user.name }]];
            }

            const rows = [...approvedProfiles.values()]
                .map((row) => ({ row, user: users.get(row.user_id) }))
                .filter(({ user }) => user && user.instructor === 1)
                .sort((a, b) => a.user.name.localeCompare(b.user.name) || a.row.id_pk - b.row.id_pk)
                .map(({ row, user }) => ({ ...row, instructor_name: user.name }));
            return [rows];
        }

        if (/FROM\s+instructor_profiles/i.test(sql) && /SELECT/i.test(sql)) {
            const userId = Number(params[0]);
            const row = approvedProfiles.get(userId);
            return [row ? [{ ...row }] : []];
        }

        if (/^\s*INSERT\s+INTO\s+instructor_profile_submissions/i.test(sql)) {
            const [userId, biography, profileImageUrl, offerings, requestId] = params;
            const duplicate = [...submissions.values()].find((s) => s.request_id === requestId);
            if (duplicate) {
                const err = new Error("Duplicate entry");
                err.code = "ER_DUP_ENTRY";
                throw err;
            }
            const id = nextSubmissionId++;
            submissions.set(id, {
                id_pk: id,
                user_id: Number(userId),
                biography,
                profile_image_url: profileImageUrl,
                offerings,
                status: "pending_review",
                request_id: requestId,
                review_reason: null,
                reviewed_by: null,
                reviewed_at: null,
                created_at: nextTimestamp()
            });
            return [{ insertId: id }];
        }

        if (/SELECT\s+id_pk,\s*user_id,\s*biography,\s*profile_image_url,\s*offerings,\s*status,\s*created_at/i.test(sql)) {
            const id = Number(params[0]);
            const row = submissions.get(id);
            return [row ? [{ ...row }] : []];
        }

        if (/SELECT\s+id_pk\s+FROM\s+instructor_profile_submissions/i.test(sql)) {
            const [userId, createdAt, , idPk] = params;
            const newer = [...submissions.values()]
                .filter(
                    (candidate) =>
                        candidate.user_id === Number(userId) &&
                        (candidate.created_at > createdAt ||
                            (candidate.created_at === createdAt && candidate.id_pk > Number(idPk)))
                )
                .sort((a, b) => b.id_pk - a.id_pk);
            return [newer.length > 0 ? [{ id_pk: newer[0].id_pk }] : []];
        }

        if (/FROM\s+instructor_profile_submissions\s+ips/i.test(sql) && /WHERE\s+ips\.user_id\s*=\s*\?\s+AND\s+ips\.request_id\s*=\s*\?/i.test(sql)) {
            const [userId, requestId] = params;
            const row = [...submissions.values()].find(
                (s) => s.user_id === Number(userId) && s.request_id === requestId
            );
            return [row ? [decorateSubmission(row)] : []];
        }

        if (/FROM\s+instructor_profile_submissions\s+ips/i.test(sql) && /WHERE\s+ips\.id_pk\s*=\s*\?/i.test(sql)) {
            const id = Number(params[0]);
            const row = submissions.get(id);
            return [row ? [decorateSubmission(row)] : []];
        }

        if (/FROM\s+instructor_profile_submissions\s+ips/i.test(sql) && /WHERE\s+ips\.user_id\s*=\s*\?/i.test(sql)) {
            const userId = Number(params[0]);
            const rows = [...submissions.values()]
                .filter((row) => row.user_id === userId)
                .sort((a, b) => (a.created_at !== b.created_at ? (a.created_at < b.created_at ? 1 : -1) : b.id_pk - a.id_pk))
                .slice(0, 1)
                .map(decorateSubmission);
            return [rows];
        }

        if (/FROM\s+instructor_profile_submissions\s+ips/i.test(sql)) {
            const filterStatus = params.length > 0 ? params[0] : null;
            const rows = [...submissions.values()]
                .filter((row) => !filterStatus || row.status === filterStatus)
                .sort((a, b) => (a.created_at !== b.created_at ? (a.created_at < b.created_at ? 1 : -1) : b.id_pk - a.id_pk))
                .map(decorateSubmission);
            return [rows];
        }

        if (/^\s*UPDATE\s+instructor_profile_submissions/i.test(sql)) {
            const [decision, feedback, reviewerId, id] = params;
            const row = submissions.get(Number(id));
            if (!row || row.status !== "pending_review") {
                return [{ affectedRows: 0 }];
            }
            row.status = decision;
            row.review_reason = feedback;
            row.reviewed_by = Number(reviewerId);
            row.reviewed_at = nextTimestamp();
            return [{ affectedRows: 1 }];
        }

        if (/^\s*INSERT\s+INTO\s+instructor_profiles/i.test(sql)) {
            const [userId, biography, profileImageUrl, offerings] = params;
            const existing = approvedProfiles.get(Number(userId));
            approvedProfiles.set(Number(userId), {
                id_pk: existing ? existing.id_pk : nextProfileId++,
                user_id: Number(userId),
                biography,
                profile_image_url: profileImageUrl,
                offerings,
                updated_at: nextTimestamp()
            });
            return [{ affectedRows: 1 }];
        }

        throw new Error(`Unexpected SQL in test fake: ${sql}`);
    }

    return {
        reset,
        query: runQuery,
        execute: runQuery,
        async getConnection() {
            let snapshot = null;
            return {
                async beginTransaction() {
                    snapshot = cloneState();
                },
                execute: runQuery,
                query: runQuery,
                async commit() {
                    snapshot = null;
                },
                async rollback() {
                    if (snapshot) {
                        approvedProfiles = snapshot.approvedProfiles;
                        submissions = snapshot.submissions;
                        snapshot = null;
                    }
                },
                release() {}
            };
        }
    };
}

const fakeDb = createFakeDb();

const TEST_USERS = {
    admin: { id: 99, clerkUserId: "clerk_admin", name: "Admin Reviewer", email: "admin@example.com", admin: true, instructor: false },
    maya: { id: 10, clerkUserId: "clerk_maya", name: "Maya Instructor", email: "maya@example.com", admin: false, instructor: true },
    jordan: { id: 11, clerkUserId: "clerk_jordan", name: "Jordan Instructor", email: "jordan@example.com", admin: false, instructor: true },
    standard: { id: 50, clerkUserId: "clerk_user", name: "Standard User", email: "user@example.com", admin: false, instructor: false }
};

stub("conf/database.js", fakeDb);
stub("middleware/account.js", {
    getAllUsers: (req, res) => res.json([])
});
stub("middleware/auth.js", {
    requireApplicationUser(req, res, next) {
        const user = TEST_USERS[req.headers["x-test-user"]];
        if (!user) return res.status(401).json({ error: "Please sign in." });
        req.applicationUser = user;
        req.applicationPermissions = { administrator: user.admin, instructor: user.instructor };
        return next();
    },
    isLoggedIn(req, res, next) {
        const user = TEST_USERS[req.headers["x-test-user"]];
        if (!user) return res.status(401).json({ error: "Please sign in." });
        req.applicationUser = user;
        req.applicationPermissions = { administrator: user.admin, instructor: user.instructor };
        return next();
    },
    isAdmin(req, res, next) {
        if (!req.applicationPermissions?.administrator) {
            return res.status(403).json({ error: "You do not have permission to access this resource." });
        }
        return next();
    },
    requireRole(role) {
        return (req, res, next) => {
            const user = TEST_USERS[req.headers["x-test-user"]];
            if (!user) return res.status(401).json({ error: "Please sign in." });
            req.applicationUser = user;
            req.applicationPermissions = { administrator: user.admin, instructor: user.instructor };
            const allowed =
                (role === "administrator" && user.admin) ||
                (role === "instructor" && user.instructor);
            if (!allowed) {
                return res.status(403).json({ error: "You do not have permission to access this resource." });
            }
            return next();
        };
    }
});

const adminRoutes = require("../routes/admin");
const instructorRoutes = require("../routes/instructor");
const publicInstructorsRoutes = require("../routes/instructors");

const app = express();
app.use(express.json());
app.use("/api/admin", adminRoutes);
app.use("/api/instructor", instructorRoutes);
app.use("/api/instructors", publicInstructorsRoutes);
app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message || "Server error" });
});

async function request(method, urlPath, { user, body } = {}) {
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address();

    try {
        const headers = { Accept: "application/json" };
        if (user) headers["x-test-user"] = user;
        if (body !== undefined) headers["Content-Type"] = "application/json";

        const response = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
        });

        return {
            status: response.status,
            headers: response.headers,
            body: await response.json().catch(() => null)
        };
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

test.beforeEach(() => {
    fakeDb.reset();
});

test("full submit, reject, revise, approve, and public showcase flow", async () => {
    const initialPublic = await request("GET", "/api/instructors");
    assert.equal(initialPublic.status, 200);
    assert.equal(initialPublic.headers.get("cache-control"), "no-store");
    assert.deepEqual(initialPublic.body, []);

    const firstSubmit = await request("PUT", "/api/instructor/profile", {
        user: "maya",
        body: {
            biography: "Pending bio for Maya",
            profileImageUrl: "https://example.com/maya-v1.jpg",
            offerings: "Restorative Yoga",
            requestId: "req-maya-1"
        }
    });
    assert.equal(firstSubmit.status, 201);
    assert.equal(firstSubmit.body.submission.status, "pending_review");

    const publicWhilePending = await request("GET", "/api/instructors");
    assert.equal(publicWhilePending.status, 200);
    assert.deepEqual(publicWhilePending.body, []);

    const pendingList1 = await request("GET", "/api/admin/instructor-submissions?status=pending_review", {
        user: "admin"
    });
    assert.equal(pendingList1.status, 200);
    assert.equal(pendingList1.body.length, 1);
    assert.equal(pendingList1.body[0].id, firstSubmit.body.submission.id);

    const rejectFirst = await request(
        "POST",
        `/api/admin/instructor-submissions/${firstSubmit.body.submission.id}/decision`,
        {
            user: "admin",
            body: {
                decision: "rejected",
                feedback: "Please add more detail about your teaching experience."
            }
        }
    );
    assert.equal(rejectFirst.status, 200);
    assert.equal(rejectFirst.body.status, "rejected");

    const pendingAfterReject = await request("GET", "/api/admin/instructor-submissions?status=pending_review", {
        user: "admin"
    });
    assert.equal(pendingAfterReject.status, 200);
    assert.equal(pendingAfterReject.body.length, 0);

    const publicAfterFirstReject = await request("GET", "/api/instructors");
    assert.deepEqual(publicAfterFirstReject.body, []);

    const mayaPortalRejected = await request("GET", "/api/instructor/profile", { user: "maya" });
    assert.equal(mayaPortalRejected.status, 200);
    assert.equal(mayaPortalRejected.body.hasApprovedProfile, false);
    assert.equal(mayaPortalRejected.body.latestSubmission.status, "rejected");
    assert.equal(
        mayaPortalRejected.body.latestSubmission.feedback,
        "Please add more detail about your teaching experience."
    );
    assert.equal(mayaPortalRejected.body.latestSubmission.reviewedBy, "Admin Reviewer");
    assert.ok(mayaPortalRejected.body.latestSubmission.reviewedAt);

    const secondSubmit = await request("PUT", "/api/instructor/profile", {
        user: "maya",
        body: {
            biography: "Certified yoga instructor with 8 years of community wellness teaching.",
            profileImageUrl: "https://example.com/maya-v2.jpg",
            offerings: "Restorative Yoga, Breathwork",
            requestId: "req-maya-2"
        }
    });
    assert.equal(secondSubmit.status, 201);

    const approveSecond = await request(
        "POST",
        `/api/admin/instructor-submissions/${secondSubmit.body.submission.id}/decision`,
        {
            user: "admin",
            body: {
                decision: "approved",
                feedback: "Looks great, published!"
            }
        }
    );
    assert.equal(approveSecond.status, 200);

    const pendingAfterApprove = await request("GET", "/api/admin/instructor-submissions?status=pending_review", {
        user: "admin"
    });
    assert.equal(pendingAfterApprove.body.length, 0);

    const publicAfterApprove = await request("GET", "/api/instructors");
    assert.equal(publicAfterApprove.status, 200);
    assert.equal(publicAfterApprove.body.length, 1);
    const publicMaya = publicAfterApprove.body[0];
    assert.equal(publicMaya.name, "Maya Instructor");
    assert.equal(publicMaya.biography, "Certified yoga instructor with 8 years of community wellness teaching.");
    assert.equal(publicMaya.profileImageUrl, "https://example.com/maya-v2.jpg");
    assert.equal(publicMaya.offerings, "Restorative Yoga, Breathwork");
    for (const forbidden of [
        "email",
        "instructorEmail",
        "userId",
        "clerkUserId",
        "reviewReason",
        "feedback",
        "reviewedBy",
        "reviewedAt",
        "status",
        "requestId"
    ]) {
        assert.equal(forbidden in publicMaya, false, `Public response must not include ${forbidden}`);
    }

    const publicById = await request("GET", `/api/instructors/${publicMaya.id}`);
    assert.equal(publicById.status, 200);
    assert.equal(publicById.body.name, "Maya Instructor");

    const mayaPortalApproved = await request("GET", "/api/instructor/profile", { user: "maya" });
    assert.equal(mayaPortalApproved.status, 200);
    assert.equal(mayaPortalApproved.body.hasApprovedProfile, true);
    assert.equal(
        mayaPortalApproved.body.profile.biography,
        "Certified yoga instructor with 8 years of community wellness teaching."
    );
    assert.equal(mayaPortalApproved.body.latestSubmission.status, "approved");
    assert.equal(mayaPortalApproved.body.latestSubmission.feedback, "Looks great, published!");
});

test("subsequent rejection leaves last approved public profile unchanged while instructor sees decision", async () => {
    const initial = await request("PUT", "/api/instructor/profile", {
        user: "maya",
        body: {
            biography: "Approved biography v1",
            profileImageUrl: "https://example.com/maya-v1.jpg",
            offerings: "Restorative Yoga",
            requestId: "req-preserve-1"
        }
    });
    assert.equal(initial.status, 201);

    const approveInitial = await request(
        "POST",
        `/api/admin/instructor-submissions/${initial.body.submission.id}/decision`,
        {
            user: "admin",
            body: { decision: "approved", feedback: "Published" }
        }
    );
    assert.equal(approveInitial.status, 200);

    const followUp = await request("PUT", "/api/instructor/profile", {
        user: "maya",
        body: {
            biography: "Unapproved draft bio that should never go public.",
            profileImageUrl: "https://example.com/maya-v2.jpg",
            offerings: "Experimental Offering",
            requestId: "req-preserve-2"
        }
    });
    assert.equal(followUp.status, 201);

    const publicWhilePending = await request("GET", "/api/instructors");
    assert.equal(publicWhilePending.body.length, 1);
    assert.equal(publicWhilePending.body[0].biography, "Approved biography v1");
    assert.equal(publicWhilePending.body[0].offerings, "Restorative Yoga");

    const rejectFollowUp = await request(
        "POST",
        `/api/admin/instructor-submissions/${followUp.body.submission.id}/decision`,
        {
            user: "admin",
            body: {
                decision: "rejected",
                feedback: "Please keep the existing offering wording."
            }
        }
    );
    assert.equal(rejectFollowUp.status, 200);

    const publicAfterReject = await request("GET", "/api/instructors");
    assert.equal(publicAfterReject.body.length, 1);
    assert.equal(publicAfterReject.body[0].biography, "Approved biography v1");
    assert.equal(publicAfterReject.body[0].profileImageUrl, "https://example.com/maya-v1.jpg");
    assert.equal(publicAfterReject.body[0].offerings, "Restorative Yoga");

    const mayaPortal = await request("GET", "/api/instructor/profile", { user: "maya" });
    assert.equal(mayaPortal.status, 200);
    assert.equal(mayaPortal.body.hasApprovedProfile, true);
    assert.equal(mayaPortal.body.profile.biography, "Approved biography v1");
    assert.equal(mayaPortal.body.latestSubmission.status, "rejected");
    assert.equal(mayaPortal.body.latestSubmission.feedback, "Please keep the existing offering wording.");
});

test("enforces instructor portal auth, URL validation, idempotent requestId, and public 404s", async () => {
    assert.equal((await request("GET", "/api/instructor/profile")).status, 401);
    assert.equal((await request("GET", "/api/instructor/profile", { user: "standard" })).status, 403);
    assert.equal((await request("GET", "/api/instructors/abc")).status, 404);
    assert.equal((await request("GET", "/api/instructors/100")).status, 404);

    const badUrl = await request("PUT", "/api/instructor/profile", {
        user: "jordan",
        body: {
            biography: "Jordan bio",
            profileImageUrl: "javascript:alert(1)",
            offerings: "Meditation",
            requestId: "req-bad-url"
        }
    });
    assert.equal(badUrl.status, 400);

    const first = await request("PUT", "/api/instructor/profile", {
        user: "jordan",
        body: {
            biography: "Jordan bio",
            profileImageUrl: "https://example.com/jordan.jpg",
            offerings: "Meditation",
            requestId: "req-jordan-dup"
        }
    });
    assert.equal(first.status, 201);

    const duplicate = await request("PUT", "/api/instructor/profile", {
        user: "jordan",
        body: {
            biography: "Jordan bio",
            profileImageUrl: "https://example.com/jordan.jpg",
            offerings: "Meditation",
            requestId: "req-jordan-dup"
        }
    });
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.submission.id, first.body.submission.id);
});

