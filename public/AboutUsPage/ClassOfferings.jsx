import {useState} from "react";
import "../css/theme.css";
import "./ClassOfferings.css";
import { OFFERINGS, instructorsFor, instructorAnchor, offeringAnchor } from "./aboutData.js";

const SCHEDULE = "/calendar";

function OfferingImage({src, alt}) {
    const [failedSrc, setFailedSrc] = useState("");
    if (!src || failedSrc === src) {
        return (
            <div className="offerings-image offerings-image--placeholder" aria-hidden="true">
                Heal One World
            </div>
        );
    }
    return <img className="offerings-image" src={src} alt={alt ?? ""} loading="lazy" onError={() => setFailedSrc(src)}/>
}

export default function ClassOfferings({ instructors = [], instructorStatus = "ready" }) {
    return (
        <section className="offerings" aria-labelledby="offerings-heading">
            <h2 id="offerings-heading">Class Offerings</h2>
            <p className="offerings-intro">
                This is a sample section of class offerings to be displayed to the user. Dates and times 
                for each class will be displayed on the Calendar.
            </p>
            <p className="pb-4"><a href={SCHEDULE}>View Calendar</a></p>

            {OFFERINGS.length === 0 ? (
                <p className="offerings-empty">Class offerings placeholder.</p>
            ) : (
                <ul className="offerings-grid">
                    {OFFERINGS.map((offering) => {
                        const teachers = instructorsFor(offering, instructors);
                        return (
                            <li
                                key={offering.id}
                                id={offeringAnchor(offering.id)}
                                className="offerings-card"
                                tabIndex={-1}
                            >
                                <OfferingImage src={offering.image} alt={offering.imageAlt} />
                                <h3>{offering.name}</h3>
                                <p>{offering.description}</p>
                                <p className="offerings-meta">
                                    <strong>Instructors:</strong>{" "}
                                    {instructorStatus === "loading" ? (
                                        "Loading..."
                                    ) : instructorStatus === "error" ? (
                                        "Unavailable"
                                    ) : teachers.length === 0 ? (
                                        "TBA"
                                    ) : (
                                        teachers.map((person, index) => (
                                            <span key={person.id}>
                                                {index > 0 && ", "}
                                                <a href={`#${instructorAnchor(person.id)}`}>{person.name}</a>
                                            </span>
                                        ))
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