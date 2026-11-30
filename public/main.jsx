import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider } from "@clerk/react";

import ClerkCallback from "./components/Login/ClerkCallback.jsx";
import Login from "./components/Login/Login.jsx";
import Signup from "./components/Login/Signup.jsx";

import AccountDashboard from "./components/Account/AccountDashboard.jsx";
import AccountSettings from "./components/Account/AccountSettings.jsx";
import ApplicationAccountGate, {
    useApplicationPermissions
} from "./components/Account/ApplicationAccountGate.jsx";
import EmailVerification from "./components/Account/EmailVerification.jsx";

import VolunteerDashboard from "./components/Volunteer/VolunteerDashboard.jsx";
import VolunteerClassCreate from "./components/Volunteer/VolunteerClassCreate.jsx";
import VolunteerClassList from "./components/Volunteer/VolunteerClassList.jsx";
import VolunteerClassDetail from "./components/Volunteer/VolunteerClassDetail.jsx";
import VolunteerProfile from "./components/Volunteer/VolunteerProfile.jsx";
import InstructorProfile from "./components/Volunteer/InstructorProfile.jsx";
import ClassesSignIn from "./components/Classes/ClassesSignIn.jsx";
import UserClasses from "./components/Classes/UserClasses.jsx";

import ViewUsers from "./admin/viewusers/ViewUsers.jsx";
import Dashboard from "./admin/dashboard/Dashboard.jsx";
import AdminBlogPosts from "./admin/blog/AdminBlogPosts.jsx";
import Announcements from "./admin/announcements/admin-announcements.jsx";
import ClassList from "./admin/classes/ClassList.jsx";
import ClassEdit from "./admin/classes/ClassEdit.jsx";
import ClassCreate from "./admin/classes/ClassCreate.jsx";
import ClassRoster from "./admin/classes/ClassRoster.jsx";
import VolunteerApplication from "./components/Volunteer/VolunteerApplication.jsx";
import VolunteerApplicationList from "./admin/volunteers/VolunteerApplicationList.jsx";
import VolunteerApplicationReview from "./admin/volunteers/VolunteerApplicationReview.jsx";
import InstructorSubmissionList from "./admin/instructors/InstructorSubmissionList.jsx";
import InstructorSubmissionReview from "./admin/instructors/InstructorSubmissionReview.jsx";


import BlogArticle from "./components/Blog/BlogArticle.jsx";
import PublicBlog from "./components/Blog/PublicBlog.jsx";
import PublicAnnouncements from "./PublicAnnouncements/public_announcements.jsx";
import AboutUs from "./AboutUsPage/AboutUs.jsx";
import Contact from "./ContactPage/Contact.jsx";
import Donate from "./DonatePage/Donate.jsx";
import PublicHeader from "./components/Header/PublicHeader.jsx";
import Footer from "./components/Footer/Footer.jsx";

import "./css/layout.css";
import "./css/theme.css";
import "./css/components.css";
import "./css/not-found.css";

function dashboardDestination(permissions) {
    if (permissions?.administrator === true) return "/admin/dashboard";
    if (permissions?.approvedVolunteer === true || permissions?.instructor === true) return "/volunteer";
    return "/account";
}

function DashboardLanding() {
    const permissions = useApplicationPermissions();
    const destination = dashboardDestination(permissions);

    useEffect(() => {
        if (path !== destination) window.location.replace(destination);
    }, [destination]);

    if (path === destination) return <AccountDashboard />;

    return <main className="container"><p role="status">Opening your dashboard…</p></main>;
}

function AdminDashboardPage() {
    const permissions = useApplicationPermissions();
    if (permissions?.administrator === true) return <Dashboard />;

    return (
        <main className="container">
            <p>Administrator access is required.</p>
            <a href="/dashboard">Back to your dashboard</a>
        </main>
    );
}

function VolunteerBlogPage() {
    return <VolunteerDashboard showBlogPosts />;
}

const accountPaths = [
    "/dashboard",
    "/account",
    "/account/settings",
    "/admin/dashboard",
    "/admin/blog",
    "/volunteer",
    "/volunteer/blog"
];

const pages = {
    "/login": Login,
    "/sign-in": Login,
    "/sign-in/sso-callback": ClerkCallback,
    "/sso-callback": ClerkCallback,
    "/dashboard": DashboardLanding,
    "/account": DashboardLanding,
    "/account/settings": AccountSettings,
    "/admin/viewusers": ViewUsers,
    "/admin/dashboard": AdminDashboardPage,
    "/admin/blog": AdminBlogPosts,
    "/admin/announcements": Announcements,
    "/admin/instructors": InstructorSubmissionList,

    "/admin/classes": ClassList,
    "/admin/classes/new": ClassCreate,
    "/admin/volunteers": VolunteerApplicationList,
    "/PublicAnnouncements": PublicAnnouncements,
    "/blog": PublicBlog,
    "/sign-up": Signup,
    "/verify-email": EmailVerification,
    "/volunteer": VolunteerDashboard,
    "/volunteer/classes/new": VolunteerClassCreate,
    "/volunteer/classes/upcoming": () => <VolunteerClassList period="upcoming" />,
    "/volunteer/classes/previous": () => <VolunteerClassList period="past" />,
    "/volunteer/blog": VolunteerBlogPage,
    "/volunteer/profile": VolunteerProfile,
    "/instructor/profile": InstructorProfile,
    "/volunteer/apply": VolunteerApplication,
    "/classes/sign-in": ClassesSignIn,
    "/user-classes": UserClasses,
    "/about": AboutUs,
    "/contact": Contact,
    "/donate": Donate
};

function NotFound() {
    return (
        <main className="not-found container" aria-labelledby="not-found-title">
            <p className="not-found__code">404</p>
            <h1 id="not-found-title">Page not found</h1>
            <p>The page you’re looking for may have moved or no longer exists.</p>
            <div className="not-found__actions">
                <a className="button button--primary" href="/">Back to home</a>
                <a className="button button--outline" href="/classes">Browse classes</a>
            </div>
        </main>
    );
}

const path = window.location.pathname.replace(/\/+$/, "") || "/";
const instructorSubmissionMatch = path.match(/^\/admin\/instructors\/(\d+)$/);


// This route includes the class ID, for example /admin/classes/12/edit.
const classEditMatch = path.match(/^\/admin\/classes\/(\d+)\/edit$/);
// HOW-147: /admin/classes/12/roster
const classRosterMatch = path.match(/^\/admin\/classes\/(\d+)(?:\/roster)?$/);
const volunteerApplicationMatch = path.match(/^\/admin\/volunteers\/(\d+)$/);
const volunteerClassMatch = path.match(/^\/volunteer\/classes\/(\d+)$/);
const blogArticleMatch = path.match(/^\/blog\/([^/]+)$/);

function ClassEditPage() {
    return <ClassEdit classId={classEditMatch[1]} />;
}

function ClassRosterPage() {
    return <ClassRoster classId={classRosterMatch[1]} />;
}

function VolunteerApplicationReviewPage() {
    return <VolunteerApplicationReview applicationId={volunteerApplicationMatch[1]} />;
}

function VolunteerClassDetailPage() {
    return <VolunteerClassDetail classId={volunteerClassMatch[1]} />;
}

function BlogArticlePage() {
    return <BlogArticle publicId={blogArticleMatch[1]} />;
}
function InstructorSubmissionReviewPage() {
    return <InstructorSubmissionReview submissionId={instructorSubmissionMatch[1]} />;
}

const Page =
    pages[path] ||
    (classEditMatch ? ClassEditPage :
     classRosterMatch ? ClassRosterPage :
     volunteerApplicationMatch ? VolunteerApplicationReviewPage :
     volunteerClassMatch ? VolunteerClassDetailPage :
     blogArticleMatch ? BlogArticlePage :
     instructorSubmissionMatch ? InstructorSubmissionReviewPage :
     path.startsWith("/sign-in/") ? Login :
     path.startsWith("/sign-up/") ? Signup :
     NotFound);

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

const usesPublicHeader = [
    "/about",
    "/PublicAnnouncements",
    "/contact",
    "/donate",
    "/blog"
].includes(path) || Boolean(blogArticleMatch);

createRoot(document.getElementById("root")).render(
    <StrictMode>
        {publishableKey ? (
            <ClerkProvider publishableKey={publishableKey}>
                {usesPublicHeader && <PublicHeader />}

                {accountPaths.includes(path) ? (
                    <ApplicationAccountGate>
                        <Page />
                    </ApplicationAccountGate>
                ) : (
                    <Page />
                )}

                {usesPublicHeader && <Footer />}
            </ClerkProvider>
        ) : (
            <p>VITE_CLERK_PUBLISHABLE_KEY is missing from .env</p>
        )}
    </StrictMode>
);
