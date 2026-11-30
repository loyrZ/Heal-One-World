import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import VolunteerLayout from "./VolunteerLayout.jsx";
import "./Volunteer.css";
import "./VolunteerProfile.css";
import "./InstructorProfile.css";

const INITIAL_FORM = { biography: "", profileImageUrl: "", offerings: "" };
const URL_RE = /^https?:\/\/.+/i;

const STATUS_LABELS = {
    pending_review: "Pending review",
    approved: "Approved",
    rejected: "Rejected"
};

export default function InstructorProfile() {
    const { isLoaded, isSignedIn } = useAuth();
    const [access, setAccess] = useState("loading"); // loading | ok | denied | error
    const [attempt, setAttempt] = useState(0);
    const [loadError, setLoadError] = useState("");
    const [user, setUser] = useState(null);
    const [form, setForm] = useState(INITIAL_FORM);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState({ type: "", text: "" });
    const [saving, setSaving] = useState(false);
    const [submission, setSubmission] = useState(null);
    const [requestId, setRequestId] = useState(() => crypto.randomUUID());

    useEffect(() => {
        if (!isLoaded) return;
        if (!isSignedIn) {
            window.location.assign("/login");
            return;
        }
        const controller = new AbortController();
        setAccess("loading");
        fetch("/api/instructor/profile", { headers: { Accept: "application/json" }, signal: controller.signal })
            .then(async (res) => {
                if (res.status === 401) return window.location.assign("/login");
                if (res.status === 403) return setAccess("denied");
                const data = await res.json().catch(() => null);
                if (!res.ok || !data) throw new Error(data?.error || "Instructor profile could not be loaded.");
                setUser(data.user || null);
                setForm({
                    biography: data.profile?.biography ?? "",
                    profileImageUrl: data.profile?.profileImageUrl ?? "",
                    offerings: data.profile?.offerings ?? ""
                });
                setSubmission(data.latestSubmission || null);
                setAccess("ok");
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                setLoadError(err.message);
                setAccess("error");
            });
        return () => controller.abort();
    }, [isLoaded, isSignedIn, attempt]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((f) => ({ ...f, [name]: value }));
        setRequestId(crypto.randomUUID());
    };

    const validate = () => {
        const next = {};
        if (form.biography.trim().length > 5000) next.biography = "Biography must be 5000 characters or fewer.";
        if (form.offerings.trim().length > 2000) next.offerings = "Offerings must be 2000 characters or fewer.";
        const image = form.profileImageUrl.trim();
        if (image && !URL_RE.test(image)) next.profileImageUrl = "Image URL must start with http:// or https://.";
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleRevise = () => {
        setForm({
            biography: submission.biography ?? "",
            profileImageUrl: submission.profileImageUrl ?? "",
            offerings: submission.offerings ?? ""
        });
        setErrors({});
        setRequestId(crypto.randomUUID());
        setMessage({ type: "info", text: "Loaded your rejected version. Update it and resubmit." });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving || !validate()) return;
        setSaving(true);
        setMessage({ type: "", text: "" });
        try {
            const res = await fetch("/api/instructor/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({
                    biography: form.biography.trim(),
                    profileImageUrl: form.profileImageUrl.trim(),
                    offerings: form.offerings.trim(),
                    requestId
                })
            });
            if (res.status === 401) return window.location.assign("/login");
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not submit your changes.");
            if (data.submission) setSubmission(data.submission);
            setMessage({ type: "success", text: data.message || "Profile changes submitted for review." });
        } catch (err) {
            setMessage({ type: "error", text: err.message });
        } finally {
            setSaving(false);
        }
    };

    if (!isLoaded || !isSignedIn || access === "loading") {
        return <p className="vol-message" role="status">Loading...</p>;
    }
    if (access === "denied") {
        return (
            <div className="vol-message" role="alert">
                <p>You do not have instructor access to manage an instructor profile.</p>
                <p><a href="/volunteer">Back to Volunteer dashboard</a></p>
            </div>
        );
    }
    if (access === "error") {
        return (
            <div className="vol-message" role="alert">
                <p>{loadError}</p>
                <button type="button" className="vol-button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            </div>
        );
    }

    return (
        <VolunteerLayout identity={user} tone="grey">
            <h1>Instructor Profile</h1>
            <p className="vol-subtitle">
                Updates appear on the About Us page after administrator approval.
            </p>
            {submission && (
                <section className="vol-card">
                    <div className="inst-status-header">
                        <h2>Latest Submission</h2>
                        <span className={`inst-status-badge inst-status-badge--${submission.status}`}>
                            {STATUS_LABELS[submission.status] || submission.status}
                        </span>
                    </div>
                    {submission.feedback && (
                        <div className="inst-feedback" role="note">
                            <strong>Administrator Feedback</strong>
                            <p>{submission.feedback}</p>
                        </div>
                    )}
                    {submission.status === "rejected" && (
                        <button type="button" className="vol-button vol-button--outline" onClick={handleRevise}>
                            Load Rejected Version to Revise
                        </button>
                    )}
                </section>
            )}
            <section className="vol-card">
                <h2>Edit Profile Details</h2>
                <form onSubmit={handleSubmit} className="vol-form" noValidate>
                    <div className="vol-field vol-wide">
                        <label htmlFor="biography">Biography ({form.biography.length}/5000)</label>
                        <textarea id="biography" name="biography" rows={5} value={form.biography}
                            onChange={handleChange} disabled={saving}
                            aria-invalid={errors.biography ? "true" : "false"} aria-describedby="biography-error" />
                        <p id="biography-error" className="vol-error">{errors.biography}</p>
                    </div>
                    <div className="vol-field vol-wide">
                        <label htmlFor="profileImageUrl">Profile Image URL (optional)</label>
                        <input id="profileImageUrl" name="profileImageUrl" type="url" value={form.profileImageUrl}
                            onChange={handleChange} disabled={saving}
                            aria-invalid={errors.profileImageUrl ? "true" : "false"} aria-describedby="profileImageUrl-error" />
                        <p id="profileImageUrl-error" className="vol-error">{errors.profileImageUrl}</p>
                    </div>
                    <div className="vol-field vol-wide">
                        <label htmlFor="offerings">Associated Offerings ({form.offerings.length}/2000)</label>
                        <textarea id="offerings" name="offerings" rows={3} value={form.offerings}
                            onChange={handleChange} disabled={saving}
                            aria-invalid={errors.offerings ? "true" : "false"} aria-describedby="offerings-error" />
                        <p id="offerings-error" className="vol-error">{errors.offerings}</p>
                    </div>
                    <div className="vol-wide">
                        <button type="submit" className="vol-button" disabled={saving}>
                            {saving ? "Submitting..." : "Submit Changes for Review"}
                        </button>
                        {message.text && (
                            <p role="status" className={
                                message.type === "error" ? "vol-error"
                                    : message.type === "info" ? "inst-info" : "vol-success"
                            }>
                                {message.text}
                            </p>
                        )}
                    </div>
                </form>
            </section>
        </VolunteerLayout>
    );
}