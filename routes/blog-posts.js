"use strict";

const express = require("express");
const { requireApplicationUser, requireRole } = require("../middleware/auth");
const posts = require("../services/blog-posts");

const router = express.Router();
const MAX_UNSIGNED_INT = 4294967295;
const PUBLIC_POST_ID = /^[A-Za-z0-9_-]{16}$/;
const FIELD_LIMITS = { title: 160, summary: 400, content: 30000 };
const COVER_IMAGE_FIELD = "coverImageUrl";
const PUBLIC_IMAGE_PATH = /^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:avif|gif|jpe?g|png|webp)$/i;

function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validId(value) {
    return Number.isInteger(value) && value > 0 && value <= MAX_UNSIGNED_INT;
}

function parsePostId(value) {
    if (!/^[1-9]\d{0,9}$/.test(value)) return null;
    const id = Number(value);
    return validId(id) ? id : null;
}

function readPost(req, res) {
    const body = req.body;
    if (!isObject(body) || Object.keys(body).some(key => key !== COVER_IMAGE_FIELD && !Object.hasOwn(FIELD_LIMITS, key))) {
        res.status(400).json({ error: "Send a title, summary, article content, and an optional cover image path." });
        return null;
    }

    const values = {};
    const errors = {};

    for (const [field, limit] of Object.entries(FIELD_LIMITS)) {
        const value = typeof body[field] === "string" ? body[field].trim() : "";
        if (!value || value.length > limit) {
            errors[field] = `Enter between 1 and ${limit} characters.`;
        } else {
            values[field] = value;
        }
    }

    if (Object.hasOwn(body, COVER_IMAGE_FIELD)) {
        const cover = typeof body.coverImageUrl === "string" ? body.coverImageUrl.trim() : null;
        if (cover === null || cover.length > 255 || (cover !== "" && !PUBLIC_IMAGE_PATH.test(cover))) {
            errors.coverImageUrl = "Enter a site image path such as /images/awareness-festival.png.";
        } else {
            values.coverImageUrl = cover || null;
        }
    }

    if (Object.keys(errors).length) {
        res.status(400).json({ error: "Please check the post fields.", errors });
        return null;
    }

    return values;
}

function readDecision(req, res) {
    const body = req.body;
    if (!isObject(body) ||
        Object.keys(body).some(key => !["revision", "decision", "feedback"].includes(key)) ||
        !validId(body.revision) || !["approve", "reject"].includes(body.decision)) {
        res.status(400).json({ error: "Send an approval or rejection and the revision you reviewed." });
        return null;
    }

    const feedback = typeof body.feedback === "string" ? body.feedback.trim() : "";
    if ((body.feedback !== undefined && typeof body.feedback !== "string") || feedback.length > 1000) {
        res.status(400).json({ error: "Feedback must be text up to 1000 characters." });
        return null;
    }

    if (body.decision === "reject" && !feedback) {
        res.status(400).json({ error: "Enter feedback before rejecting this post." });
        return null;
    }

    return { revision: body.revision, decision: body.decision, feedback };
}

function noStore(_req, res, next) {
    res.set("Cache-Control", "no-store");
    next();
}

function postMissing(res) {
    return res.status(404).json({ error: "Blog post not found." });
}

function finishChange(res, result) {
    if (result === "missing") return postMissing(res);
    if (result === "conflict") {
        return res.status(409).json({ error: "The post changed or is no longer in the required state. Refresh and try again." });
    }
    return res.status(204).end();
}

function requireBlogContributor(req, res, next) {
    const { approvedVolunteer, instructor, administrator } = req.applicationPermissions;
    if (approvedVolunteer !== true && instructor !== true && administrator !== true) {
        return res.status(403).json({
            error: "Blog contributions are open to approved volunteers, instructors, and administrators."
        });
    }
    return next();
}

router.use("/mine", noStore, requireApplicationUser, requireBlogContributor);
router.use("/admin", noStore, requireRole("administrator"));

router.get("/public", noStore, async (_req, res) => {
    res.json(await posts.listPublishedPosts());
});

router.get("/public/:publicId", noStore, async (req, res) => {
    const { publicId } = req.params;
    if (!PUBLIC_POST_ID.test(publicId)) return postMissing(res);

    const post = await posts.getPublishedPost(publicId);
    return post ? res.json(post) : postMissing(res);
});

router.get("/mine", async (req, res) => {
    res.json(await posts.listOwnPosts(req.applicationUser.id));
});

router.post("/mine", async (req, res) => {
    const values = readPost(req, res);
    if (!values) return;

    res.status(201).json(await posts.createPost(req.applicationUser.id, values));
});

router.put("/mine/:id", async (req, res) => {
    const id = parsePostId(req.params.id);
    if (!id) return postMissing(res);

    const values = readPost(req, res);
    if (!values) return;

    return finishChange(res, await posts.saveOwnPost(id, req.applicationUser.id, values));
});

router.post("/mine/:id/submit", async (req, res) => {
    const id = parsePostId(req.params.id);
    if (!id) return postMissing(res);

    const isAdministrator = req.applicationPermissions.administrator === true;
    const result = await posts.submitOwnPost(id, req.applicationUser.id, isAdministrator);
    if (result !== "saved") return finishChange(res, result);

    return res.json({ status: isAdministrator ? "approved" : "pending" });
});

router.get("/admin", async (_req, res) => {
    res.json(await posts.listAdminPosts());
});

router.post("/admin/:id/review", async (req, res) => {
    const id = parsePostId(req.params.id);
    if (!id) return postMissing(res);

    const decision = readDecision(req, res);
    if (!decision) return;

    return finishChange(res, await posts.reviewPost(id, req.applicationUser.id, decision));
});

router.post("/admin/:id/unpublish", async (req, res) => {
    const id = parsePostId(req.params.id);
    if (!id) return postMissing(res);

    return finishChange(res, await posts.unpublishPost(id));
});

router.delete("/admin/:id", async (req, res) => {
    const id = parsePostId(req.params.id);
    if (!id) return postMissing(res);

    return finishChange(res, await posts.deletePost(id));
});

router.use(noStore, (_req, res) => {
    res.status(404).json({ error: "Blog API route not found." });
});

router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    console.error("Blog API request failed:", error.code || error.name);
    return res.status(500).json({ error: "The blog service is unavailable." });
});

module.exports = router;
