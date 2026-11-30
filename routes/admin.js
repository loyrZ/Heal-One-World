// routes/admin.js
"use strict";

const express = require("express");
const path = require("path");
const { isLoggedIn, isAdmin } = require("../middleware/auth");
const { getAllUsers } = require("../middleware/account");
const instructorProfiles = require("../services/instructor-profiles");

const router = express.Router();

router.use(isLoggedIn, isAdmin);

router.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "views", "admin.html"));
});

router.get("/viewUsers", (req, res) => {
    res.redirect("/admin/viewusers");
});

router.get("/admin/users", isLoggedIn, isAdmin, getAllUsers,
    async function (req, res, next) {
        console.log("This shouldnt be able to pass now.");
    }
);

router.get("/dashboard", isLoggedIn, isAdmin, (req, res, next) => next());

// Instructor Submissions
function parseId(value) {
    return /^[1-9]\d{0,9}$/.test(String(value)) ? Number(value) : null;
}

router.use("/instructor-submissions", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.get("/instructor-submissions", async (req, res, next) => {
    try {
        const { status } = req.query;

        if (status && !instructorProfiles.STATUSES.includes(status)) {
            return res.status(400).json({ error: "Invalid submission status." });
        }

        const submissions = await instructorProfiles.listAdminSubmissions(status);
        return res.json(submissions);
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ error: err.message });
        }
        return next(err);
    }
});

router.get("/instructor-submissions/:id", async (req, res, next) => {
    try {
        const id = parseId(req.params.id);
        const result = id ? await instructorProfiles.getAdminSubmission(id) : null;

        if (!result) {
            return res.status(404).json({ error: "Submission not found." });
        }

        return res.json(result);
    } catch (err) {
        return next(err);
    }
});

router.post("/instructor-submissions/:id/decision", async (req, res, next) => {
    try {
        const id = parseId(req.params.id);
        if (!id) {
            return res.status(404).json({ error: "Submission not found." });
        }

        const { decision, feedback, reason } = req.body ?? {};

        if (!["approved", "rejected"].includes(decision)) {
            return res.status(400).json({ error: "Decision must be approved or rejected." });
        }

        const rawFeedback = feedback !== undefined ? feedback : reason;
        if (rawFeedback !== undefined && rawFeedback !== null && typeof rawFeedback !== "string") {
            return res.status(400).json({ error: "Review feedback must be text." });
        }

        if (typeof rawFeedback === "string" && rawFeedback.trim().length > 2000) {
            return res.status(400).json({
                error: "Review feedback must be 2000 characters or fewer."
            });
        }

        const result = await instructorProfiles.decideSubmission({
            id,
            decision,
            feedback: rawFeedback,
            reviewerId: req.applicationUser.id
        });
        return res.json(result);
    } catch (err) {
        if (err.status === 409) {
            return res.status(409).json({
                error: err.message,
                code: err.code,
                currentStatus: err.currentStatus ?? null,
                latestSubmissionId: err.latestSubmissionId ?? null
            });
        }
        if (err.status) {
            return res.status(err.status).json({ error: err.message });
        }
        return next(err);
    }
});

module.exports = router;