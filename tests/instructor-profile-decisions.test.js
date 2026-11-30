"use strict";

// HOW-564: Tests for admin approval and rejection of submitted instructor profile changes.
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
        [10, { id_pk: 10, name: "Maya Instructor", email: "maya@example.com" }],
        [11, { id_pk: 11, name: "Jordan Instructor", email: "jordan@example.com" }],
        [99, { id_pk: 99, name: "Admin Reviewer", email: "admin@example.com" }],
        [100, { id_pk: 100, name: "Second Admin", email: "admin2@example.com" }]
    ]);

    let approvedProfiles = new Map();
    let submissions = new Map();
    let failOnApprovedUpsert = false;
    let simulateConcurrentAlreadyDecided = false;
    let transactionLog = [];

    function reset() {
        approvedProfiles = new Map([
            [
                10,
                {
                    id_pk: 1,
                    user_id: 10,
                    biography: "Original approved biography.",
                    profile_image_url: "https://example.com/original.jpg",
                    offerings: "Restorative Yoga",
                    updated_at: "2026-11-01T10:00:00.000Z"
                }
            ]
        ]);

        submissions = new Map([
            [
                1,
                {
                    id_pk: 1,
                    user_id: 10,
                    biography: "Updated biography for Maya.",
                    profile_image_url: "https://example.com/maya-new.jpg",
                    offerings: "Restorative Yoga, Breathwork",
                    status: "pending_review",
                    request_id: "req-1",
                    review_reason: null,
                    reviewed_by: null,
                    reviewed_at: null,
                    created_at: "2026-11-10T10:00:00.000Z"
                }
            ],
            [
                2,
                {
                    id_pk: 2,
                    user_id: 10,
                    biography: "Newer biography for Maya.",
                    profile_image_url: "https://example.com/maya-newest.jpg",
                    offerings: "Breathwork, Sound Healing",
                    status: "pending_review",
                    request_id: "req-2",
                    review_reason: null,
                    reviewed_by: null,
                    reviewed_at: null,
                    created_at: "2026-11-12T10:00:00.000Z"
                }
            ],
            [
                3,
                {
                    id_pk: 3,
                    user_id: 11,
                    biography: "First profile for Jordan.",
                    profile_image_url: "https://example.com/jordan.jpg",
                    offerings: "Guided Meditation",
                    status: "pending_review",
                    request_id: "req-3",
                    review_reason: null,
                    reviewed_by: null,
                    reviewed_at: null,
                    created_at: "2026-11-11T10:00:00.000Z"
                }
            ],
            [
                4,
                {
                    id_pk: 4,
                    user_id: 11,
                    biography: "Earlier already-approved submission.",
                    profile_image_url: "",
                    offerings: "Meditation",
                    status: "approved",
                    request_id: "req-4",
                    review_reason: null,
                    reviewed_by: 99,
                    reviewed_at: "2026-11-05T12:00:00.000Z",
                    created_at: "2026-11-04T10:00:00.000Z"
                }
            ]
        ]);

        failOnApprovedUpsert = false;
        simulateConcurrentAlreadyDecided = false;
        transactionLog = [];
    }

    reset();

    function cloneState() {
        return {
            approvedProfiles: new Map(
                [...approvedProfiles.entries()].map(([k, v]) => [k, { ...v }])
            ),
            submissions: new Map(
                [...submissions.entries()].map(([k, v]) => [k, { ...v }])
            )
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
            .sort((a, b) => {
                if (a.created_at !== b.created_at) {
                    return a.created_at < b.created_at ? 1 : -1;
                }
                return b.id_pk - a.id_pk;
            });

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
        if (/FROM\s+instructor_profiles/i.test(sql) && /SELECT/i.test(sql)) {
            const userId = Number(params[0]);
            const row = approvedProfiles.get(userId);
            return [row ? [{ ...row }] : []];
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

        if (/FROM\s+instructor_profile_submissions\s+ips/i.test(sql) && /WHERE\s+ips\.id_pk\s*=\s*\?/i.test(sql)) {
            const id = Number(params[0]);
            const row = submissions.get(id);
            return [row ? [decorateSubmission(row)] : []];
        }

        if (/FROM\s+instructor_profile_submissions\s+ips/i.test(sql)) {
            const filterStatus = params.length > 0 ? params[0] : null;
            const rows = [...submissions.values()]
                .filter((row) => !filterStatus || row.status === filterStatus)
                .sort((a, b) => {
                    if (a.created_at !== b.created_at) {
                        return a.created_at < b.created_at ? 1 : -1;
                    }
                    return b.id_pk - a.id_pk;
                })
                .map(decorateSubmission);
            return [rows];
        }

        if (/^\s*UPDATE\s+instructor_profile_submissions/i.test(sql)) {
            const [decision, feedback, reviewerId, id] = params;
            const row = submissions.get(Number(id));
            if (!row || row.status !== "pending_review" || simulateConcurrentAlreadyDecided) {
                return [{ affectedRows: 0 }];
            }
            row.status = decision;
            row.review_reason = feedback;
            row.reviewed_by = Number(reviewerId);
            row.reviewed_at = "2026-11-25T15:30:00.000Z";
            return [{ affectedRows: 1 }];
        }

        if (/^\s*INSERT\s+INTO\s+instructor_profiles/i.test(sql)) {
            if (failOnApprovedUpsert) {
                throw new Error("Simulated write failure on instructor_profiles");
            }
            const [userId, biography, profileImageUrl, offerings] = params;
            const existing = approvedProfiles.get(Number(userId));
            approvedProfiles.set(Number(userId), {
                id_pk: existing ? existing.id_pk : approvedProfiles.size + 1,
                user_id: Number(userId),
                biography,
                profile_image_url: profileImageUrl,
                offerings,
                updated_at: "2026-11-25T15:30:00.000Z"
            });
            return [{ affectedRows: 1 }];
        }

        throw new Error(`Unexpected SQL in test fake: ${sql}`);
    }

    return {
        reset,
        get approvedProfiles() {
            return approvedProfiles;
        },
        get submissions() {
            return submissions;
        },
        get transactionLog() {
            return transactionLog;
        },
        setFailOnApprovedUpsert(value) {
            failOnApprovedUpsert = value;
        },
        setSimulateConcurrentAlreadyDecided(value) {
            simulateConcurrentAlreadyDecided = value;
        },
        query: runQuery,
        execute: runQuery,
        async getConnection() {
            let snapshot = null;
            let released = false;

            return {
                async beginTransaction() {
                    snapshot = cloneState();
                    transactionLog.push("begin");
                },
                execute: runQuery,
                query: runQuery,
                async commit() {
                    snapshot = null;
                    transactionLog.push("commit");
                },
                async rollback() {
                    if (snapshot) {
                        approvedProfiles = snapshot.approvedProfiles;
                        submissions = snapshot.submissions;
                        snapshot = null;
                    }
                    transactionLog.push("rollback");
                },
                release() {
                    released = true;
                    transactionLog.push("release");
                },
                isReleased() {
                    return released;
                }
            };
        }
    };
}

const fakeDb = createFakeDb();

const TEST_USERS = {
    admin: { id: 99, clerkUserId: "clerk_admin", name: "Admin Reviewer", email: "admin@example.com", admin: true },
    admin2: { id: 100, clerkUserId: "clerk_admin2", name: "Second Admin", email: "admin2@example.com", admin: true },
    instructor: { id: 10, clerkUserId: "clerk_inst", name: "Maya Instructor", email: "maya@example.com", admin: false },
    standard: { id: 50, clerkUserId: "clerk_user", name: "Standard User", email: "user@example.com", admin: false }
};

stub("conf/database.js", fakeDb);
stub("middleware/account.js", {
    getAllUsers: (req, res) => res.json([])
});
stub("middleware/auth.js", {
    requireApplicationUser(req, res, next) {
        const key = req.headers["x-test-user"];
        const user = TEST_USERS[key];
        if (!user) {
            return res.status(401).json({ error: "Please sign in." });
        }
        req.applicationUser = user;
        req.applicationPermissions = { administrator: user.admin };
        return next();
    },
    isLoggedIn(req, res, next) {
        const key = req.headers["x-test-user"];
        const user = TEST_USERS[key];
        if (!user) {
            return res.status(401).json({ error: "Please sign in." });
        }
        req.applicationUser = user;
        req.applicationPermissions = { administrator: user.admin };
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
            if (role === "administrator" && req.applicationPermissions?.administrator) {
                return next();
            }
            return res.status(403).json({ error: "You do not have permission to access this resource." });
        };
    }
});

const adminRoutes = require("../routes/admin");
const app = express();
app.use(express.json());
app.use("/api/admin", adminRoutes);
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

test("non-admin and signed-out callers cannot list, view, or decide instructor submissions", async () => {
    assert.equal((await request("GET", "/api/admin/instructor-submissions")).status, 401);
    assert.equal((await request("GET", "/api/admin/instructor-submissions", { user: "standard" })).status, 403);
    assert.equal((await request("GET", "/api/admin/instructor-submissions/2", { user: "instructor" })).status, 403);
    assert.equal(
        (await request("POST", "/api/admin/instructor-submissions/2/decision", {
            user: "instructor",
            body: { decision: "approved" }
        })).status,
        403
    );
});

test("admin list and detail return submissions with outdated indicator and approved profile", async () => {
    const listRes = await request("GET", "/api/admin/instructor-submissions?status=pending_review", {
        user: "admin"
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.headers.get("cache-control"), "no-store");
    assert.equal(listRes.body.length, 3);

    const sub1 = listRes.body.find((item) => item.id === 1);
    const sub2 = listRes.body.find((item) => item.id === 2);
    assert.equal(sub1.isOutdated, true);
    assert.equal(sub1.latestSubmissionId, 2);
    assert.equal(sub2.isOutdated, false);

    const detailRes = await request("GET", "/api/admin/instructor-submissions/2", {
        user: "admin"
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.submission.id, 2);
    assert.equal(detailRes.body.current.biography, "Original approved biography.");
});


test("approving the latest submission updates instructor_profiles and saves reviewer, date, status, and feedback", async () => {
    const res = await request("POST", "/api/admin/instructor-submissions/2/decision", {
        user: "admin",
        body: {
            decision: "approved",
            feedback: "  Great update!  ",
            reviewerId: 999
        }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.decision, "approved");
    assert.equal(res.body.status, "approved");
    assert.equal(res.body.reviewerId, 99);
    assert.equal(res.body.reviewedBy, "Admin Reviewer");
    assert.ok(res.body.reviewedAt);
    assert.equal(res.body.feedback, "Great update!");

    const approved = fakeDb.approvedProfiles.get(10);
    assert.equal(approved.biography, "Newer biography for Maya.");
    assert.equal(approved.profile_image_url, "https://example.com/maya-newest.jpg");
    assert.equal(approved.offerings, "Breathwork, Sound Healing");
    assert.equal(res.body.current.biography, "Newer biography for Maya.");

    const storedSub = fakeDb.submissions.get(2);
    assert.equal(storedSub.status, "approved");
    assert.equal(storedSub.reviewed_by, 99);
    assert.ok(storedSub.reviewed_at);
    assert.equal(storedSub.review_reason, "Great update!");
});

test("approving a first-time instructor submission inserts a new approved profile", async () => {
    assert.equal(fakeDb.approvedProfiles.has(11), false);

    const res = await request("POST", "/api/admin/instructor-submissions/3/decision", {
        user: "admin",
        body: { decision: "approved" }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "approved");
    assert.equal(res.body.feedback, null);

    const approved = fakeDb.approvedProfiles.get(11);
    assert.ok(approved);
    assert.equal(approved.biography, "First profile for Jordan.");
    assert.equal(approved.offerings, "Guided Meditation");
});

test("rejecting a submission preserves the approved profile and saves feedback, reviewer, date, and status", async () => {
    const res = await request("POST", "/api/admin/instructor-submissions/2/decision", {
        user: "admin",
        body: {
            decision: "rejected",
            feedback: "Please include class schedule details in offerings."
        }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.decision, "rejected");
    assert.equal(res.body.status, "rejected");
    assert.equal(res.body.reviewerId, 99);
    assert.equal(res.body.reviewedBy, "Admin Reviewer");
    assert.ok(res.body.reviewedAt);
    assert.equal(res.body.feedback, "Please include class schedule details in offerings.");

    const approved = fakeDb.approvedProfiles.get(10);
    assert.equal(approved.biography, "Original approved biography.");
    assert.equal(approved.profile_image_url, "https://example.com/original.jpg");
    assert.equal(approved.offerings, "Restorative Yoga");
    assert.equal(res.body.current.biography, "Original approved biography.");

    const storedSub = fakeDb.submissions.get(2);
    assert.equal(storedSub.status, "rejected");
    assert.equal(storedSub.reviewed_by, 99);
    assert.equal(storedSub.review_reason, "Please include class schedule details in offerings.");
});


test("already reviewed submissions cannot be decided again", async () => {
    const alreadyApproved = await request("POST", "/api/admin/instructor-submissions/4/decision", {
        user: "admin2",
        body: { decision: "rejected", feedback: "Too late" }
    });
    assert.equal(alreadyApproved.status, 409);
    assert.equal(alreadyApproved.body.code, "submission_already_reviewed");
    assert.equal(alreadyApproved.body.currentStatus, "approved");
    assert.equal(fakeDb.submissions.get(4).status, "approved");

    const first = await request("POST", "/api/admin/instructor-submissions/3/decision", {
        user: "admin",
        body: { decision: "rejected", feedback: "Needs edits" }
    });
    assert.equal(first.status, 200);

    const second = await request("POST", "/api/admin/instructor-submissions/3/decision", {
        user: "admin2",
        body: { decision: "approved" }
    });
    assert.equal(second.status, 409);
    assert.equal(second.body.code, "submission_already_reviewed");
    assert.equal(second.body.currentStatus, "rejected");
    assert.equal(fakeDb.approvedProfiles.has(11), false);
});

test("outdated pending submissions are rejected with 409 and latestSubmissionId", async () => {
    const res = await request("POST", "/api/admin/instructor-submissions/1/decision", {
        user: "admin",
        body: { decision: "approved" }
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.code, "submission_outdated");
    assert.equal(res.body.latestSubmissionId, 2);

    assert.equal(fakeDb.submissions.get(1).status, "pending_review");
    assert.equal(fakeDb.submissions.get(1).reviewed_by, null);
    assert.equal(fakeDb.approvedProfiles.get(10).biography, "Original approved biography.");
});

test("concurrent update affecting zero rows fails with 409 and rolls back", async () => {
    fakeDb.setSimulateConcurrentAlreadyDecided(true);

    const res = await request("POST", "/api/admin/instructor-submissions/2/decision", {
        user: "admin",
        body: { decision: "approved" }
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.code, "submission_already_reviewed");
    assert.deepEqual(fakeDb.transactionLog, ["begin", "rollback", "release"]);
});

test("failure while saving approved profile rolls back submission status so no partial decision remains", async () => {
    fakeDb.setFailOnApprovedUpsert(true);

    const res = await request("POST", "/api/admin/instructor-submissions/2/decision", {
        user: "admin",
        body: { decision: "approved", feedback: "Approved" }
    });

    assert.equal(res.status, 500);
    assert.deepEqual(fakeDb.transactionLog, ["begin", "rollback", "release"]);

    const storedSub = fakeDb.submissions.get(2);
    assert.equal(storedSub.status, "pending_review");
    assert.equal(storedSub.reviewed_by, null);
    assert.equal(storedSub.reviewed_at, null);
    assert.equal(storedSub.review_reason, null);
    assert.equal(fakeDb.approvedProfiles.get(10).biography, "Original approved biography.");
});

test("validates ids, statuses, decisions, and feedback", async () => {
    assert.equal((await request("GET", "/api/admin/instructor-submissions?status=bogus", { user: "admin" })).status, 400);
    assert.equal((await request("GET", "/api/admin/instructor-submissions/abc", { user: "admin" })).status, 404);
    assert.equal((await request("GET", "/api/admin/instructor-submissions/999", { user: "admin" })).status, 404);
    assert.equal(
        (await request("POST", "/api/admin/instructor-submissions/2/decision", {
            user: "admin",
            body: { decision: "pending_review" }
        })).status,
        400
    );
    assert.equal(
        (await request("POST", "/api/admin/instructor-submissions/2/decision", {
            user: "admin",
            body: { decision: "rejected", feedback: 123 }
        })).status,
        400
    );
    assert.equal(
        (await request("POST", "/api/admin/instructor-submissions/2/decision", {
            user: "admin",
            body: { decision: "rejected", feedback: "x".repeat(2001) }
        })).status,
        400
    );
});

