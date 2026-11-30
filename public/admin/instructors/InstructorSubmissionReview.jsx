import { useEffect, useState } from "react";
import AdminLayout from "../AdminLayout.jsx";
import "../volunteers/VolunteerApplications.css";
import "./InstructorSubmissions.css";

const STATUS_LABELS = {
    pending_review: "Pending review",
    approved: "Approved",
    rejected: "Rejected"
};

const MAX_FEEDBACK_LENGTH = 2000;
const SAFE_IMAGE_URL_RE = /^https?:\/\//i;

function formatDate(value) {
    return new Date(value).toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function ProfileFields({ heading, profile, emptyNotice }) {
    if (!profile) {
        return (
            <section className="admin-instructor-review__card">
                <h2>{heading}</h2>
                <p className="admin-instructor-review__muted">{emptyNotice}</p>
            </section>
        );
    }

    const imageUrl = profile.profileImageUrl || "";
    const showPreview = SAFE_IMAGE_URL_RE.test(imageUrl);

    return (
        <section className="admin-instructor-review__card">
            <h2>{heading}</h2>

            <div className="admin-instructor-review__field">
                <h3>Biography</h3>
                <p className={profile.biography ? undefined : "admin-instructor-review__muted"}>
                    {profile.biography || "Not provided"}
                </p>
            </div>

            <div className="admin-instructor-review__field">
                <h3>Offerings</h3>
                <p className={profile.offerings ? undefined : "admin-instructor-review__muted"}>
                    {profile.offerings || "Not provided"}
                </p>
            </div>

            <div className="admin-instructor-review__field">
                <h3>Profile Image URL</h3>
                <p className={imageUrl ? undefined : "admin-instructor-review__muted"}>
                    {imageUrl || "Not provided"}
                </p>
                {showPreview && (
                    <img
                        className="admin-instructor-review__image"
                        src={imageUrl}
                        alt={`${heading} instructor portrait`}
                    />
                )}
            </div>
        </section>
    );
}

export default function InstructorSubmissionReview({ submissionId }) {
    const [reloadCount, setReloadCount] = useState(0);
    const [state, setState] = useState({
        status: "loading",
        submission: null,
        current: null,
        error: null
    });
    const [feedback, setFeedback] = useState("");
    const [decisionState, setDecisionState] = useState({
        saving: false,
        error: "",
        message: ""
    });

    useEffect(() => {
        const controller = new AbortController();

        setState((current) => ({
            status: current.submission ? current.status : "loading",
            submission: current.submission,
            current: current.current,
            error: null
        }));

        fetch(`/api/admin/instructor-submissions/${submissionId}`, {
            headers: { Accept: "application/json" },
            signal: controller.signal
        })
            .then(async (response) => {
                const body = await response.json().catch(() => null);

                if (!response.ok) {
                    throw new Error(body?.error || "Submission could not be loaded.");
                }

                return body;
            })
            .then((body) => {
                if (!controller.signal.aborted) {
                    setState({
                        status: "ready",
                        submission: body.submission,
                        current: body.current || null,
                        error: null
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setState({
                        status: "error",
                        submission: null,
                        current: null,
                        error
                    });
                }
            });

        return () => controller.abort();
    }, [submissionId, reloadCount]);

    async function handleDecision(decision) {
        setDecisionState({ saving: true, error: "", message: "" });

        try {
            const response = await fetch(
                `/api/admin/instructor-submissions/${submissionId}/decision`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Accept: "application/json"
                    },
                    body: JSON.stringify({
                        decision,
                        feedback
                    })
                }
            );
            const body = await response.json().catch(() => ({}));

            if (response.status === 409) {
                setDecisionState({
                    saving: false,
                    error: body.error || "This submission can no longer be reviewed.",
                    message: ""
                });
                setReloadCount((count) => count + 1);
                return;
            }

            if (!response.ok) {
                throw new Error(body.error || "The decision could not be saved.");
            }

            setState((current) => ({
                ...current,
                submission: body.submission || {
                    ...current.submission,
                    status: body.status || decision,
                    reviewedBy: body.reviewedBy ?? current.submission?.reviewedBy,
                    reviewedAt: body.reviewedAt ?? current.submission?.reviewedAt,
                    feedback: body.feedback ?? null,
                    reviewReason: body.reviewReason ?? null
                },
                current: body.current !== undefined ? body.current : current.current
            }));
            setDecisionState({
                saving: false,
                error: "",
                message: decision === "approved"
                    ? "Profile changes approved and saved."
                    : "Profile changes rejected. The approved profile was preserved."
            });
        } catch (error) {
            setDecisionState({
                saving: false,
                error: error.message || "The decision could not be saved.",
                message: ""
            });
        }
    }

    if (state.status === "loading") {
        return (
            <AdminLayout>
                <p className="admin-volunteers__message" role="status">
                    Loading instructor profile submission...
                </p>
            </AdminLayout>
        );
    }

    if (state.status === "error" || !state.submission) {
        return (
            <AdminLayout>
                <a href="/admin/instructors">← Back to submissions</a>
                <p className="admin-volunteers__message admin-volunteers__message--error" role="alert">
                    {state.error?.message || "Submission not found."}
                </p>
            </AdminLayout>
        );
    }

    const { submission, current } = state;
    const savedFeedback = submission.feedback ?? submission.reviewReason;
    const canDecide = submission.status === "pending_review" && !submission.isOutdated;

    return (
        <AdminLayout>
            <a href="/admin/instructors">← Back to submissions</a>
            <h1>Review: {submission.instructorName || "Instructor"}</h1>
            <p className="admin-subtitle">Submission #{submission.id}</p>

            {decisionState.message && (
                <div
                    className="admin-instructor-review__notice admin-instructor-review__notice--success"
                    role="status"
                >
                    <p>{decisionState.message}</p>
                    <a href="/admin/instructors">Return to pending submissions</a>
                </div>
            )}

            {decisionState.error && (
                <p className="admin-volunteers__message admin-volunteers__message--error" role="alert">
                    {decisionState.error}
                </p>
            )}

            {submission.isOutdated && submission.latestSubmissionId && (
                <div className="admin-instructor-review__notice" role="status">
                    <p>
                        This submission is outdated because a newer profile submission exists for
                        this instructor.
                    </p>
                    <a href={`/admin/instructors/${submission.latestSubmissionId}`}>
                        View latest submission
                    </a>
                </div>
            )}

            <dl className="admin-volunteers__details">
                <dt>Instructor</dt>
                <dd>{submission.instructorName || "Unknown"}</dd>

                {submission.instructorEmail && (
                    <>
                        <dt>Email</dt>
                        <dd>
                            <a href={`mailto:${submission.instructorEmail}`}>
                                {submission.instructorEmail}
                            </a>
                        </dd>
                    </>
                )}

                <dt>Submitted</dt>
                <dd>{formatDate(submission.submittedAt)}</dd>

                <dt>Review status</dt>
                <dd>
                    <span className={`admin-volunteers__status admin-volunteers__status--${submission.status}`}>
                        {STATUS_LABELS[submission.status] || submission.status}
                    </span>
                </dd>

                {submission.reviewedBy && (
                    <>
                        <dt>Reviewed by</dt>
                        <dd>{submission.reviewedBy}</dd>
                    </>
                )}

                {submission.reviewedAt && (
                    <>
                        <dt>Decision date</dt>
                        <dd>{formatDate(submission.reviewedAt)}</dd>
                    </>
                )}

                {savedFeedback && (
                    <>
                        <dt>Feedback</dt>
                        <dd>{savedFeedback}</dd>
                    </>
                )}
            </dl>

            <div className="admin-instructor-review__comparison">
                <ProfileFields
                    heading="Submitted Profile Version"
                    profile={submission}
                    emptyNotice="No submission content found."
                />
                <ProfileFields
                    heading="Current Approved Profile"
                    profile={current}
                    emptyNotice="No approved profile has been published yet."
                />
            </div>

            {canDecide && (
                <section className="admin-volunteers__decision">
                    <h2>Make a decision</h2>

                    <label htmlFor="review-feedback">
                        Feedback for instructor <span>(optional)</span>
                    </label>
                    <textarea
                        id="review-feedback"
                        value={feedback}
                        onChange={(event) => setFeedback(event.target.value)}
                        rows={5}
                        maxLength={MAX_FEEDBACK_LENGTH}
                        disabled={decisionState.saving}
                    />
                    <p className="admin-instructor-review__char-count">
                        {feedback.length}/{MAX_FEEDBACK_LENGTH}
                    </p>

                    <div className="admin-volunteers__decision-actions">
                        <button
                            type="button"
                            disabled={decisionState.saving}
                            onClick={() => handleDecision("approved")}
                        >
                            {decisionState.saving ? "Saving..." : "Approve changes"}
                        </button>
                        <button
                            type="button"
                            disabled={decisionState.saving}
                            onClick={() => handleDecision("rejected")}
                        >
                            {decisionState.saving ? "Saving..." : "Reject changes"}
                        </button>
                    </div>
                </section>
            )}
        </AdminLayout>
    );
}

