"use strict";

const express = require("express");
const path = require("path");
const db = require("../conf/database");

const router = express.Router();
const publicDirectory = path.join(__dirname, "..", "public");
const registrationPagesDirectory = path.join(
    __dirname,
    "..",
    "Register For Classes Page"
);

// Check the server and database connection.
router.get("/health", async (req, res) => {
  try {
    await db.query("SELECT 1");
    res.json({ server: "ok", db: "ok" });
  } catch (err) {
    res.status(503).json({
      server: "ok",
      db: "down",
      reason: err.code || err.message
    });
  }
});

// Support browser favicon requests from standalone pages.
router.get("/favicon.ico", (_req, res) => {
  res.sendFile(path.join(publicDirectory, "images", "logo.png"));
});

// Preserve the homepage route added by the team.
router.get(["/", "/home", "/home.html"], (req, res) => {
  res.sendFile(path.join(publicDirectory, "home.html"));
});


// Connect the existing navigation address to the team's React login.
router.get("/signin.html", (req, res) => {
  res.redirect("/sign-in");
});

// Preserve the existing About Us navigation address.
router.get("/about.html", (req, res) => {
  res.redirect("/about");
});

router.get("/donate.html", (req, res) => {
  res.redirect("/donate");
});

router.get("/blog.html", (req, res) => {
  res.redirect("/blog");
});

const placeholderRoutes = [
  "/programs.html",
  "/volunteer.html",
  "/rent.html"
];

router.get(placeholderRoutes, (req, res) => {
  res.sendFile(path.join(publicDirectory, "coming-soon.html"));
});

// The incoming account route contained unfinished example code.
// Return an explicit response until its owner implements it.
router.post("/addaccount", (req, res) => {
  res.status(501).json({
    error: "Account creation is not implemented on this endpoint."
  });
});
// HOW-141: Shared loader for published classes, used by the calendar and class pages.
router.get("/js/class-schedule.js", (req, res) => {
  res.sendFile(path.join(publicDirectory, "js", "class-schedule.js"));
});

// Serve the standalone registration pages and their sibling assets locally.
router.use(
  "/register",
  express.static(registrationPagesDirectory, { index: false })
);

// Serve the existing class page and its required assets.
const classPageFiles = [
  "/classes/ClassPage.html",
  "/classes/ClassPageStyle.css",
  "/classes/ViewClassesButtons.js",
  "/classes/RegisterForClassButton.js",
  "/classes/style.css",
  "/classes/FilterButtons.js"
];

// HOW-141: Public list of upcoming classes.
router.get("/classes/upcoming.html", (req, res) => {
  res.sendFile(
    path.join(__dirname, "..", "Upcoming Classes Practice", "Header & Section.html")
  );
});

// HOW-141: Public calendar and its assets.
const calendarFiles = [
  "/calendar/Calendar.html",
  "/calendar/Calendar.css",
  "/calendar/calendar.js",
  "/calendar/FilterCalendar.js"
];

router.get(calendarFiles, (req, res) => {
  res.sendFile(
    path.join(__dirname, "..", "Calendar", path.basename(req.path))
  );
});

router.get("/calendar", (req, res) => {
  res.redirect("/calendar/Calendar.html");
});

router.get(classPageFiles, (req, res) => {
  res.sendFile(
    path.join(
      __dirname,
      "..",
      "Upcoming Classes Practice",
      path.basename(req.path)
    )
  );
});

// Preserve existing class links and open the listing when no class is selected.
router.get(["/classes", "/classes.html"], (req, res) => {
  const classId = req.query.id;

  if (typeof classId === "string" && /^\d+$/.test(classId)) {
    return res.redirect(`/classes/ClassPage.html?id=${classId}`);
  }

  return res.redirect("/classes/upcoming.html");
});

// Serve the shared HTML header used by the homepage.
router.get("/components/header.html", (req, res) => {
  res.sendFile(
    path.join(publicDirectory, "components", "header.html")
  );
});
module.exports = router;