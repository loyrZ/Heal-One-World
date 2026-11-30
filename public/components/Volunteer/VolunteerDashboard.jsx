import { useEffect, useState } from "react";
import { useApplicationAccount } from "../Account/ApplicationAccountGate.jsx";
import ContributorPosts from "../Blog/ContributorPosts.jsx";
import "../../css/theme.css";
import "./Volunteer.css";
import "./VolunteerDashboard.css";
import VolunteerLayout from "./VolunteerLayout.jsx";
import { STATUS_LABELS, formatShortDate, formatTime } from "../../admin/classes/classData.mjs";

export default function VolunteerDashboard({ showBlogPosts = false }) {
    const account = useApplicationAccount();
    const permissions = account?.permissions;
    const isApprovedVolunteer = permissions?.approvedVolunteer === true;
    const isInstructor = permissions?.instructor === true;

    if (showBlogPosts && permissions?.administrator === true) {
        return (
            <main className="vol-message">
                <a href="/admin/blog?view=write">Write a post in the admin dashboard</a>
            </main>
        );
    }

    if (!isApprovedVolunteer && !isInstructor) {
        return (
            <main className="vol-message">
                <p>Approved volunteer or instructor access is required.</p>
                <a href="/dashboard">Back to your dashboard</a>
            </main>
        );
    }

    return (
        <VolunteerLayout identity={account.user} showSettings={isApprovedVolunteer}>
            {showBlogPosts ? <ContributorPosts /> : <VolunteerOverview />}
        </VolunteerLayout>
    );
}

function VolunteerOverview() {
    const [classes, setClasses] = useState({ status: "loading", data: null });

    useEffect(() => {
        let cancelled = false;

        fetch("/api/classes/instructor/dashboard", { headers: { Accept: "application/json" } })
            .then(async (res) => {
                if (cancelled) return;
                if (res.ok) {
                    setClasses({ status: "ready", data: await res.json() });
                } else if (res.status === 403) {
                    setClasses({ status: "unavailable", data: null });
                } else {
                    setClasses({ status: "error", data: null });
                }
            })
            .catch(() => {
                if (!cancelled) setClasses({ status: "error", data: null });
            });

        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <>
            <h1>Volunteer dashboard</h1>
            <p className="vol-subtitle">
                Manage the classes you host and submit new classes for staff approval.
            </p>
            <p className="vol-notice" role="note">
                New class submissions are reviewed by staff before they appear on the public calendar.
            </p>

            <div className="vol-stats">
                {[
                    ["Upcoming hosted", classes.data?.totals.upcoming],
                    ["Pending approval", classes.data?.totals.pending],
                    ["Classes hosted", classes.data?.totals.hosted],
                ].map(([label, value]) => (
                    <div className="vol-stat" key={label}>
                        <p className="vol-stat-label">{label}</p>
                        <p className="vol-stat-value" aria-label={classes.status === "ready" ? `${value} ${label.toLowerCase()}` : "Not available yet"}>
                            {classes.status === "ready" ? value : "—"}
                        </p>
                    </div>
                ))}
            </div>

            <section className="vol-section" aria-labelledby="upcoming-heading">
                <h2 id="upcoming-heading">Upcoming hosted classes</h2>
                {classes.status === "loading" && <p className="vol-empty" role="status">Loading hosted classes…</p>}
                {classes.status === "unavailable" && <p className="vol-empty">Instructor access is required to view hosted classes.</p>}
                {classes.status === "error" && <p className="vol-empty" role="alert">Hosted classes could not be loaded.</p>}
                {classes.status === "ready" && classes.data.upcoming.length === 0 && <p className="vol-empty">No upcoming hosted classes.</p>}
                {classes.status === "ready" && classes.data.upcoming.length > 0 && (
                    <ul className="vol-submissions">
                        {classes.data.upcoming.slice(0, 5).map((item) => (
                            <li key={item.id}>
                                <span><a href={`/volunteer/classes/${item.id}`}>{item.title}</a><small>{formatShortDate(item.date)}{item.startTime && ` • ${formatTime(item.startTime)}`}</small></span>
                                <span className={`vol-class-status vol-class-status--${item.status}`}>{STATUS_LABELS[item.status]}</span>
                            </li>
                        ))}
                    </ul>
                )}
                {classes.status === "ready" && classes.data.upcoming.length > 0 && <p className="vol-section-link"><a href="/volunteer/classes/upcoming">View all upcoming classes</a></p>}
            </section>

            <section className="vol-section" aria-labelledby="recent-heading">
                <h2 id="recent-heading">Pending submissions</h2>
                {classes.status === "loading" && <p className="vol-empty" role="status">Loading submissions…</p>}
                {classes.status === "unavailable" && <p className="vol-empty">Instructor access is required to view class submissions.</p>}
                {classes.status === "error" && <p className="vol-empty" role="alert">Submissions could not be loaded.</p>}
                {classes.status === "ready" && classes.data.pending.length === 0 && (
                    <p className="vol-empty">No class submissions yet.</p>
                )}
                {classes.status === "ready" && classes.data.pending.length > 0 && (
                    <ul className="vol-submissions">
                        {classes.data.pending.slice(0, 5).map((item) => (
                            <li key={item.id}>
                                <span><a href={`/volunteer/classes/${item.id}`}>{item.title}</a><small>{formatShortDate(item.date)}{item.startTime && ` • ${formatTime(item.startTime)}`}</small></span>
                                <span className="vol-class-status vol-class-status--pending">Pending approval</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <div className="vol-dashboard__actions">
                <a className="vol-button" href="/volunteer/classes/new">Create a class</a>
                <a className="vol-link-button" href="/volunteer/classes/previous">View previous classes</a>
            </div>
        </>
    );
}
