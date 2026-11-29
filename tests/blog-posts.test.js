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

test("requires an approved volunteer or admin to contribute and an admin to manage posts", async () => {
    const calls = execute.mock.callCount();
    assert.equal((await request("GET", "/mine")).status, 401);
    assert.equal((await request("POST", "/mine", { body: VALID_POST })).status, 401);
    for (const account of ["regular", "instructor"]) {
        assert.equal((await request("GET", "/mine", { account })).status, 403);
        assert.equal((await request("POST", "/mine", { account, body: VALID_POST })).status, 403);
        assert.equal((await request("PUT", "/mine/41", { account, body: VALID_POST })).status, 403);
        assert.equal((await request("POST", "/mine/41/submit", { account })).status, 403);
    }
    for (const [method, path] of [
        ["GET", "/admin"],
        ["POST", "/admin/1/review"],
        ["POST", "/admin/1/unpublish"],
        ["DELETE", "/admin/1"]
    ]) {
        const response = await request(method, path, { account: "contributor" });
        assert.equal(response.status, 403);
        assert.equal(response.cache, "no-store");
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
        assert.deepEqual(params, [23, VALID_POST.title, VALID_POST.summary, VALID_POST.content]);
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

test("lets an administrator publish their own saved draft without a separate review", async () => {
    execute.mock.mockImplementation(async (sql, params) => {
        if (sql.startsWith("SELECT")) {
            assert.deepEqual(params, [41, 57]);
            return [[]];
        }
        assert.match(sql, /status = 'approved'/);
        assert.match(sql, /reviewer_id = \?/);
        assert.match(sql, /published_title = title, published_summary = summary, published_content = content/);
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
            assert.match(sql, /published_summary = NULL, published_content = NULL/);
            assert.match(sql, /WHERE id = \? AND published_at IS NOT NULL/);
        }
        return [{ affectedRows: 1 }];
    });

    const admin = { account: "admin" };
    assert.equal((await request("POST", "/admin/41/unpublish", admin)).status, 204);
    assert.equal((await request("DELETE", "/admin/41", admin)).status, 204);
});
