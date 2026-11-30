"use strict";

const express = require("express");
const instructorProfiles = require("../services/instructor-profiles");

const router = express.Router();

function parseId(value) {
    return /^[1-9]\d{0,9}$/.test(String(value)) ? Number(value) : null;
}

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

// GET /api/instructors
// Public showcase endpoint: returns only approved instructor profiles.
router.get("/", async (req, res, next) => {
    try {
        const profiles = await instructorProfiles.listPublicProfiles();
        res.json(profiles);
    } catch (err) {
        next(err);
    }
});

// GET /api/instructors/:id
// Public detail endpoint: returns one approved instructor profile.
router.get("/:id", async (req, res, next) => {
    try {
        const id = parseId(req.params.id);
        const profile = id ? await instructorProfiles.getPublicProfile(id) : null;

        if (!profile) {
            return res.status(404).json({ error: "Instructor profile not found." });
        }

        res.json(profile);
    } catch (err) {
        next(err);
    }
});

module.exports = router;
