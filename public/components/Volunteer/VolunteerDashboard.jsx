import { useApplicationAccount } from "../Account/ApplicationAccountGate.jsx";
import ContributorPosts from "../Blog/ContributorPosts.jsx";
import "../../css/theme.css";
import "./Volunteer.css";
import "./VolunteerDashboard.css";
import VolunteerLayout from "./VolunteerLayout.jsx";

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
    return (
        <>
            <h1>Volunteer dashboard</h1>
            <p className="vol-subtitle">
                Manage the classes you host and submit new classes for staff approval.
            </p>
            <p className="vol-notice" role="note">
                Hosting and class submissions are coming soon. These sections will fill in once they're available.
            </p>

            <div className="vol-stats">
                {["Upcoming hosted", "Pending approval", "Classes hosted"].map((label) => (
                    <div className="vol-stat" key={label}>
                        <p className="vol-stat-label">{label}</p>
                        <p className="vol-stat-value" aria-label="Not available yet">—</p>
                    </div>
                ))}
            </div>

            <section className="vol-section" aria-labelledby="upcoming-heading">
                <h2 id="upcoming-heading">Upcoming hosted classes</h2>
                <p className="vol-empty">No hosted classes yet. Class hosting is coming soon.</p>
            </section>

            <section className="vol-section" aria-labelledby="recent-heading">
                <h2 id="recent-heading">Recent submissions</h2>
                <p className="vol-empty">No submissions yet. Class submissions are coming soon.</p>
            </section>

            <button type="button" className="vol-button" disabled>
                Create a class (coming soon)
            </button>
        </>
    );
}
