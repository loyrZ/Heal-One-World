"use strict";

const express = require("express");
const { requireRole } = require("../middleware/auth");
const instructorProfiles = require("../services/instructor-profiles");

const router = express.Router();

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

// Require authenticated application user with instructor permission
router.use(requireRole("instructor"));

// GET /api/instructor/profile
// Returns approved public profile and the latest submission status for the signed-in instructor.
router.get("/profile", async (req, res, next) => {
    try {
        const userId = req.applicationUser.id;
        const profile = await instructorProfiles.getApprovedProfile(userId);
        const submission = await instructorProfiles.getLatestSubmission(userId);

        res.json({
            user: {
                id: req.applicationUser.id,
                name: req.applicationUser.name,
                email: req.applicationUser.email
            },
            hasApprovedProfile: Boolean(profile),
            profile: profile || {
                biography: "",
                profileImageUrl: "",
                offerings: ""
            },
            latestSubmission: submission || null
        });
    } catch (err) {
        next(err);
    }
});

// PUT /api/instructor/profile
// Submits a pending update for the signed-in instructor's profile.
// Ignores any client-supplied profile/user ID to enforce ownership.
router.put("/profile", async (req, res, next) => {
    try {
        const userId = req.applicationUser.id;
        const { biography, profileImageUrl, offerings, requestId } = req.body ?? {};

        if (!requestId || typeof requestId !== "string" || !requestId.trim()) {
            return res.status(400).json({ error: "Missing required field: requestId." });
        }

        const { submission, alreadyReceived } = await instructorProfiles.submitProfileUpdate({
            userId,
            biography,
            profileImageUrl,
            offerings,
            requestId
        });

        res.status(alreadyReceived ? 200 : 201).json({
            message: alreadyReceived
                ? "Your profile submission was already received."
                : "Your profile changes were submitted for review.",
            submission
        });
    } catch (err) {
        if (err.status) {
            return res.status(err.status).json({ error: err.message });
        }
        next(err);
    }
});

module.exports = router;
