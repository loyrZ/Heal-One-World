import { useState } from "react";
import "../css/theme.css";
import "./InstructorShowcase.css";
import { OFFERINGS, instructorAnchor, offeringAnchor, offeringsFor } from "./aboutData.js";

const SAFE_IMAGE_URL_RE = /^https?:\/\//i;

function initials(name) {
    return (name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("") || "IN";
}

function Avatar({ person }) {
    const photoUrl = typeof person.profileImageUrl === "string"
        ? person.profileImageUrl.trim()
        : "";
    const [failedUrl, setFailedUrl] = useState("");
    const showPhoto = SAFE_IMAGE_URL_RE.test(photoUrl) && failedUrl !== photoUrl;

    if (showPhoto) {
        return (
            <img
                className="showcase-avatar"
                src={photoUrl}
                loading="lazy"
                alt={`Photo of ${person.name}`}
                onError={() => setFailedUrl(photoUrl)}
            />
        );
    }

    return (
        <div className="showcase-avatar showcase-avatar--placeholder" aria-hidden="true">
            {initials(person.name)}
        </div>
    );
}

export default function InstructorShowcase({ state, onRetry }) {
    const current = state || { status: "ready", instructors: [], error: "" };

    return (
        <section className="showcase" aria-labelledby="instructors-heading">
            <h2 id="instructors-heading">Our instructors</h2>

            {current.status === "loading" && (
                <p className="showcase-status" role="status">
                    Loading instructor profiles...
                </p>
            )}

            {current.status === "error" && (
                <div className="showcase-error" role="alert">
                    <p>{current.error}</p>
                    <button
                        type="button"
                        className="button"
                        onClick={onRetry}
                    >
                        Try again
                    </button>
                </div>
            )}

            {current.status === "ready" && current.instructors.length === 0 && (
                <p className="showcase-empty">
                    No approved instructor profiles have been published yet.
                </p>
            )}

            {current.status === "ready" && current.instructors.length > 0 && (
                <ul className="showcase-grid">
                    {current.instructors.map((person) => {
                        const linkedOfferings = offeringsFor(person, OFFERINGS);
                        const linkedNames = new Set(
                            linkedOfferings.map((offering) => offering.name.trim().toLowerCase())
                        );
                        const extraOfferings = typeof person.offerings === "string"
                            ? person.offerings
                                .split(/[,;\n]+/)
                                .map((item) => item.trim())
                                .filter((item) => item && !linkedNames.has(item.toLowerCase()))
                            : [];

                        return (
                            <li
                                key={person.id}
                                id={instructorAnchor(person.id)}
                                className="showcase-card"
                                tabIndex={-1}
                            >
                                <Avatar person={person} />
                                <h3>{person.name}</h3>
                                <p className="showcase-bio">
                                    {person.biography?.trim() || "Biography coming soon."}
                                </p>
                                <p className="showcase-meta">
                                    <strong>Teaches:</strong>{" "}
                                    {linkedOfferings.length === 0 && extraOfferings.length === 0 ? (
                                        "TBA"
                                    ) : (
                                        <>
                                            {linkedOfferings.map((offering, index) => (
                                                <span key={offering.id}>
                                                    {index > 0 && ", "}
                                                    <a href={`#${offeringAnchor(offering.id)}`}>
                                                        {offering.name}
                                                    </a>
                                                </span>
                                            ))}
                                            {extraOfferings.length > 0 && (
                                                <>
                                                    {linkedOfferings.length > 0 && ", "}
                                                    {extraOfferings.join(", ")}
                                                </>
                                            )}
                                        </>
                                    )}
                                </p>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
