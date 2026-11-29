"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const { PassThrough } = require("node:stream");
const { after, mock, test } = require("node:test");
const express = require("express");

const auth = require("../middleware/auth");
const db = require("../conf/database");

function testIdentity(adminOnly) {
    return (req, res, next) => {
        const account = req.headers["x-test-account"];
        if (!account) return res.status(401).json({ error: "Sign in." });
        if (adminOnly && account !== "admin") return res.status(403).json({ error: "Denied." });
        req.applicationUser = { id: account === "admin" ? 57 : 23 };
        req.applicationPermissions = {
            approvedVolunteer: account === "contributor",
            administrator: account === "admin",
            instructor: account === "instructor"
        };
        next();
    };
}

mock.method(auth, "requireApplicationUser", testIdentity(false));
mock.method(auth, "requireRole", role => {
    assert.equal(role, "administrator");
    return testIdentity(true);
});
const execute = mock.method(db, "execute", async () => {
    throw new Error("Unexpected database access.");
});

const app = express();
app.use("/api/blog-posts", require("../routes/blog-posts"));
after(() => mock.restoreAll());

function request(method, pathname, { account, body } = {}) {
    return new Promise((resolve, reject) => {
        const req = new http.IncomingMessage(new PassThrough());
        req.method = method;
        req.url = `/api/blog-posts${pathname}`;
        req.headers = account ? { "x-test-account": account } : {};
        req.body = body;
        const res = new http.ServerResponse(req);

        // Exercise Express routing directly without starting a network listener.
        res.end = data => resolve({
            status: res.statusCode,
            cache: res.getHeader("Cache-Control"),
            body: data ? JSON.parse(data.toString()) : undefined
        });

        app.handle(req, res, error => reject(error || new Error("Unmatched route")));
    });
}

const VALID_POST = { title: "Yoga update", summary: "A quick recap", content: "Hello <script>alert(1)</script>" };

test("requires an blog contributor permissions and an admin to manage posts", async () => {
    const calls = execute.mock.callCount();
    assert.equal((await request("GET", "/mine")).status, 401);
    assert.equal((await request("POST", "/mine", { body: VALID_POST })).status, 401);
    const regular = { account: "regular", body: VALID_POST };
    assert.equal((await request("GET", "/mine", regular)).status, 403);
    assert.equal((await request("POST", "/mine", regular)).status, 403);
    assert.equal((await request("PUT", "/mine/41", regular)).status, 403);
    assert.equal((await request("POST", "/mine/41/submit", regular)).status, 403);
    for (const [method, path] of [
        ["GET", "/admin"],
        ["POST", "/admin/1/review"],
        ["POST", "/admin/1/unpublish"],
        ["DELETE", "/admin/1"]
    ]) {
        for (const account of ["contributor", "instructor"]) {
            const response = await request(method, path, { account });
            assert.equal(response.status, 403);
            assert.equal(response.cache, "no-store");
        }
    }
    assert.equal(execute.mock.callCount(), calls);
});

test("creates a draft under the authenticated author and rejects extra or invalid fields", async () => {
    const calls = execute.mock.callCount();
    assert.equal((await request("POST", "/mine", {
        account: "contributor", body: { ...VALID_POST, authorId: 57, status: "approved" }
    })).status, 400);
    const empty = await request("POST", "/mine", {
        account: "contributor", body: { ...VALID_POST, title: " ", content: ["not text"] }
    });
    assert.equal(empty.status, 400);
    assert.deepEqual(Object.keys(empty.body.errors), ["title", "content"]);
    assert.equal(execute.mock.callCount(), calls);

    execute.mock.mockImplementation(async (sql, params) => {
        assert.match(sql, /INSERT INTO blog_posts/);
        assert.deepEqual(params.slice(0, 4), [23, VALID_POST.title, VALID_POST.summary, VALID_POST.content]);
        assert.match(params[4], /^[A-Za-z0-9_-]{16}$/);
        assert.equal(params[5], null);
        return [{ insertId: 41 }];
    });
    const response = await request("POST", "/mine", { account: "contributor", body: VALID_POST });
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, { id: 41, status: "draft" });
});

test("keeps owner edits separate from publication and rejects changing another author's post", async () => {
    execute.mock.mockImplementation(async (sql, params) => {
        if (sql.startsWith("SELECT")) {
            assert.deepEqual(params, [41, 23]);
            return [[]];
        }
        assert.match(sql, /WHERE id = \? AND author_id = \? AND status <> 'pending'/);
        assert.doesNotMatch(sql, /published_/);
        assert.deepEqual(params.slice(-2), [41, 23]);
        return [{ affectedRows: 0 }];
    });
    const response = await request("PUT", "/mine/41", { account: "contributor", body: VALID_POST });
    assert.equal(response.status, 404);
});

test("requires an owned draft to submit for review", async () => {
    execute.mock.mockImplementation(async (sql, params) => {
        assert.match(sql, /WHERE id = \? AND author_id = \? AND status = 'draft'/);
        assert.deepEqual(params, [41, 23]);
        return [{ affectedRows: 1 }];
    });
    const response = await request("POST", "/mine/41/submit", { account: "contributor" });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: "pending" });
});

test("lets instructors create drafts and send them for review", async () => {
    execute.mock.mockImplementation(async (sql, params) => {
        if (sql.startsWith("INSERT")) {
            assert.deepEqual(params.slice(0, 4), [23, VALID_POST.title, VALID_POST.summary, VALID_POST.content]);
            assert.match(params[4], /^[A-Za-z0-9_-]{16}$/);
            assert.equal(params[5], null);
            return [{ insertId: 41 }];
        }
        assert.match(sql, /status = 'pending'/);
        assert.doesNotMatch(sql, /published_/);
        assert.deepEqual(params, [41, 23]);
        return [{ affectedRows: 1 }];
    });

    const account = "instructor";
    assert.equal((await request("POST", "/mine", { account, body: VALID_POST })).status, 201);
    const response = await request("POST", "/mine/41/submit", { account });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: "pending" });
});

test("lets an administrator publish their own saved draft without a separate review", async () => {
    execute.mock.mockImplementation(async (sql, params) => {
        if (sql.startsWith("SELECT")) {
            assert.deepEqual(params, [41, 57]);
            return [[]];
        }
        assert.match(sql, /status = 'approved'/);
        assert.match(sql, /reviewer_id = \?/);
        assert.match(sql, /published_title = title, published_summary = summary, published_content = content/);
        assert.match(sql, /published_cover_image_url = cover_image_url/);
        assert.match(sql, /WHERE id = \? AND author_id = \? AND status = 'draft'/);
        assert.deepEqual(params, [57, 41, 57]);
        return [{ affectedRows: 1 }];
    });
    const response = await request("POST", "/mine/41/submit", { account: "admin" });
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: "approved" });
});

test("publishes the reviewed revision and rejects stale reviews", async () => {
    let affectedRows = 1;
    execute.mock.mockImplementation(async (sql, params) => {
        if (sql.startsWith("SELECT")) return [[{ id: 41 }]];
        assert.match(sql, /published_title = title, published_summary = summary, published_content = content/);
        assert.match(sql, /published_cover_image_url = cover_image_url/);
        assert.match(sql, /WHERE id = \? AND status = 'pending' AND revision = \?/);
        assert.deepEqual(params, [57, 41, 2]);
        return [{ affectedRows }];
    });
    const review = { account: "admin", body: { revision: 2, decision: "approve" } };
    assert.equal((await request("POST", "/admin/41/review", review)).status, 204);
    affectedRows = 0;
    assert.equal((await request("POST", "/admin/41/review", review)).status, 409);
});

test("requires rejection feedback and preserves earlier published fields", async () => {
    const review = { account: "admin", body: { revision: 2, decision: "reject" } };
    const calls = execute.mock.callCount();
    assert.equal((await request("POST", "/admin/41/review", review)).status, 400);
    assert.equal(execute.mock.callCount(), calls);

    execute.mock.mockImplementation(async (sql, params) => {
        assert.match(sql, /status = 'rejected'/);
        assert.doesNotMatch(sql, /published_/);
        assert.deepEqual(params, ["Please revise the title.", 57, 41, 2]);
        return [{ affectedRows: 1 }];
    });
    review.body.feedback = "Please revise the title.";
    assert.equal((await request("POST", "/admin/41/review", review)).status, 204);
});

test("unpublishes the approved copy and lets an administrator delete the post", async () => {
    execute.mock.mockImplementation(async (sql, params) => {
        assert.deepEqual(params, [41]);
        if (sql.startsWith("DELETE")) {
            assert.equal(sql, "DELETE FROM blog_posts WHERE id = ?");
        } else {
            assert.match(sql, /SET published_at = NULL, published_title = NULL,/);
            assert.match(sql, /published_summary = NULL, published_content = NULL, published_cover_image_url = NULL/);
            assert.match(sql, /WHERE id = \? AND published_at IS NOT NULL/);
        }
        return [{ affectedRows: 1 }];
    });

    const admin = { account: "admin" };
    assert.equal((await request("POST", "/admin/41/unpublish", admin)).status, 204);
    assert.equal((await request("DELETE", "/admin/41", admin)).status, 204);
});

test("lists submitted posts for admins and uses the published copy while an edit is private", async () => {
    const earlier = { id: 41, title: "Published title", status: "draft" };
    execute.mock.mockImplementation(async sql => {
        assert.match(sql, /CASE WHEN post.status = 'draft' THEN post.published_title ELSE post.title END AS title/);
        assert.match(sql, /CASE WHEN post.status = 'draft' THEN post.published_content ELSE post.content END AS content/);
        assert.match(sql, /WHERE post.status <> 'draft' OR post.published_at IS NOT NULL/);
        assert.match(sql, /ORDER BY \(post.status = 'pending'\) DESC/);
        assert.match(sql, /reviewer.name AS reviewerName/);
        assert.doesNotMatch(sql, /\.email/);
        return [[earlier]];
    });

    const response = await request("GET", "/admin", { account: "admin" });
    assert.deepEqual(response.body, [earlier]);
});

test("public endpoints serve only the approved copy and return 404 when it is removed", async () => {
    const published = { publicId: "P7kQ2mVzA3xj_9Le", title: "Approved title", summary: "Published summary", coverImageUrl: "/images/awareness-festival.png", publishedAt: "2026-11-28" };
    const article = { ...published, content: "The approved article.", authorName: "Community instructor", authorRole: "Instructor" };
    const articlePath = `/public/${published.publicId}`;
    let isPublished = true;

    execute.mock.mockImplementation(async (sql, params) => {
        if (sql.startsWith("UPDATE")) {
            assert.match(sql, /SET published_at = NULL/);
            isPublished = false;
            return [{ affectedRows: 1 }];
        }

        assert.match(sql, /published_at IS NOT NULL/);
        assert.match(sql, /published_title AS title, (?:post\.)?published_summary AS summary/);
        assert.match(sql, /public_id AS publicId/);
        assert.match(sql, /published_cover_image_url AS coverImageUrl/);
        assert.doesNotMatch(sql, /email|review_feedback|reviewer_id|SELECT (?:post\.)?id,/);
        if (params) {
            assert.match(sql, /WHERE post.public_id = \? AND post.published_at IS NOT NULL/);
            assert.deepEqual(params, [published.publicId]);
            assert.match(sql, /published_content AS content/);
            assert.match(sql, /author.name AS authorName/);
            assert.match(sql, /WHEN author_permissions.admin = 1 THEN 'Administrator'\s+WHEN author_permissions.instructor = 1 THEN 'Instructor'\s+WHEN author_permissions.volunteer = 1 THEN 'Volunteer'/);
            assert.match(sql, /ELSE 'Contributor'\s+END AS authorRole/);
            assert.match(sql, /LEFT JOIN permission AS author_permissions ON author_permissions.id_fk = author.id_pk/);
        } else {
            assert.doesNotMatch(sql, /content/);
        }
        return [isPublished ? [params ? article : published] : []];
    });

    const list = await request("GET", "/public");
    assert.equal(list.status, 200);
    assert.equal(list.cache, "no-store");
    assert.deepEqual(list.body, [published]);
    assert.deepEqual((await request("GET", articlePath)).body, article);

    const removal = await request("POST", "/admin/41/unpublish", { account: "admin" });
    assert.equal(removal.status, 204);
    assert.deepEqual((await request("GET", "/public")).body, []);
    assert.equal((await request("GET", articlePath)).status, 404);
    const calls = execute.mock.callCount();
    assert.equal((await request("GET", "/public/41")).status, 404);
    assert.equal((await request("GET", "/public/abc")).status, 404);
    assert.equal(execute.mock.callCount(), calls);
    const unknown = await request("GET", `${articlePath}/unknown`);
    assert.equal(unknown.status, 404);
    assert.deepEqual(unknown.body, { error: "Blog API route not found." });
});


test("accepts approved site image paths and rejects external, traversal, and unsupported paths", async () => {
    const calls = execute.mock.callCount();
    for (const coverImageUrl of [
        "https://example.com/cover.png",
        "//example.com/cover.png",
        "/images/../cover.png",
        "/images/cover.svg"
    ]) {
        const response = await request("POST", "/mine", {
            account: "instructor", body: { ...VALID_POST, coverImageUrl }
        });
        assert.equal(response.status, 400);
        assert.ok(response.body.errors.coverImageUrl);
    }
    assert.equal(execute.mock.callCount(), calls);

    execute.mock.mockImplementation(async (sql, params) => {
        assert.match(sql, /cover_image_url/);
        assert.equal(params[5], "/images/awareness-festival.png");
        return [{ insertId: 42 }];
    });
    const response = await request("POST", "/mine", {
        account: "instructor", body: { ...VALID_POST, coverImageUrl: "/images/awareness-festival.png" }
    });
    assert.equal(response.status, 201);
});

test("distinguishes keeping an existing cover and removing it from a draft", async () => {
    let overwriteCover = false;
    execute.mock.mockImplementation(async (sql, params) => {
        assert.match(sql, /cover_image_url = IF\(\?, \?, cover_image_url\)/);
        assert.equal(params[3], overwriteCover);
        assert.equal(params[4], null);
        assert.doesNotMatch(sql, /published_cover_image_url/);
        return [{ affectedRows: 1 }];
    });
    assert.equal((await request("PUT", "/mine/41", { account: "contributor", body: VALID_POST })).status, 204);
    overwriteCover = true;
    assert.equal((await request("PUT", "/mine/41", {
        account: "contributor", body: { ...VALID_POST, coverImageUrl: "" }
    })).status, 204);
});
