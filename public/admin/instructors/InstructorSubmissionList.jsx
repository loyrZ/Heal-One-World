import { useEffect, useState } from "react";
import AdminLayout from "../AdminLayout.jsx";
import "../volunteers/VolunteerApplications.css";
import "./InstructorSubmissions.css";

const STATUS_LABELS = {
    pending_review: "Pending review",
    approved: "Approved",
    rejected: "Rejected"
};

const STATUS_OPTIONS = [
    { value: "pending_review", label: "Pending review" },
    { value: "all", label: "All submissions" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" }
];

function formatDate(value) {
    return new Date(value).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

export default function InstructorSubmissionList() {
    const [status, setStatus] = useState("pending_review");
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState({
        status: "loading",
        submissions: [],
        error: null
    });

    useEffect(() => {
        const controller = new AbortController();
        const query = status === "all" ? "" : `?status=${encodeURIComponent(status)}`;

        setState({ status: "loading", submissions: [], error: null });

        fetch(`/api/admin/instructor-submissions${query}`, {
            headers: { Accept: "application/json" },
            signal: controller.signal
        })
            .then(async (response) => {
                const body = await response.json().catch(() => null);

                if (!response.ok) {
                    const error = new Error(
                        body?.error || "Instructor submissions could not be loaded."
                    );
                    error.status = response.status;
                    throw error;
                }

                return body;
            })
            .then((submissions) => {
                if (!controller.signal.aborted) {
                    setState({ status: "ready", submissions, error: null });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setState({ status: "error", submissions: [], error });
                }
            });

        return () => controller.abort();
    }, [status, attempt]);

    useEffect(() => {
        function handlePageShow(event) {
            if (event.persisted) {
                setAttempt((value) => value + 1);
            }
        }
        window.addEventListener("pageshow", handlePageShow);
        return () => window.removeEventListener("pageshow", handlePageShow);
    }, []);

    const { status: loadStatus, submissions, error } = state;

    return (
        <AdminLayout>
            <h1>Instructor Profile Submissions</h1>
            <p className="admin-subtitle">
                Review and approve or reject submitted instructor profile changes.
            </p>

            <div className="admin-volunteers__controls">
                <label htmlFor="submission-status">Review status</label>
                <div className="admin-instructor-list__filter-row">
                    <select
                        id="submission-status"
                        value={status}
                        onChange={(event) => setStatus(event.target.value)}
                    >
                        {STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        className="admin-instructor-list__refresh"
                        onClick={() => setAttempt((value) => value + 1)}
                        disabled={loadStatus === "loading"}
                    >
                        Refresh
                    </button>
                </div>
            </div>

            {loadStatus === "loading" && (
                <p className="admin-volunteers__message" role="status">
                    Loading instructor profile submissions...
                </p>
            )}

            {loadStatus === "error" && (
                <div className="admin-volunteers__message admin-volunteers__message--error" role="alert">
                    <p>{error.message}</p>
                    <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                        Try again
                    </button>
                </div>
            )}

            {loadStatus === "ready" && submissions.length === 0 && (
                <p className="admin-volunteers__message">
                    {status === "all"
                        ? "No instructor profile submissions have been received."
                        : "No submissions match this review status."}
                </p>
            )}

            {loadStatus === "ready" && submissions.length > 0 && (
                <div className="admin-volunteers__table-wrap">
                    <table className="admin-volunteers__table">
                        <thead>
                            <tr>
                                <th scope="col">Instructor</th>
                                <th scope="col">Submitted</th>
                                <th scope="col">Review status</th>
                                <th scope="col">Reviewed by</th>
                                <th scope="col">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {submissions.map((submission) => (
                                <tr key={submission.id}>
                                    <td data-label="Instructor">{submission.instructorName}</td>
                                    <td data-label="Submitted">{formatDate(submission.submittedAt)}</td>
                                    <td data-label="Review status">
                                        <span className={`admin-volunteers__status admin-volunteers__status--${submission.status}`}>
                                            {STATUS_LABELS[submission.status] || submission.status}
                                        </span>
                                        {submission.status === "pending_review" && submission.isOutdated && (
                                            <span className="admin-volunteers__status admin-volunteers__status--outdated">
                                                Outdated
                                            </span>
                                        )}
                                    </td>
                                    <td data-label="Reviewed by">
                                        {submission.reviewedBy || "—"}
                                    </td>
                                    <td data-label="Action">
                                        <a href={`/admin/instructors/${submission.id}`}>
                                            {submission.status === "pending_review" && !submission.isOutdated
                                                ? "Review"
                                                : "View"}
                                        </a>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </AdminLayout>
    );
}

