import { OFFERINGS } from "./aboutMockData.js";

export { OFFERINGS };
export const instructorAnchor = (id) => `instructor-${id}`;
export const offeringAnchor = (id) => `offering-${id}`;

function normalizeId(id) {
    if (id === null || id === undefined) return "";
    return String(id).trim();
}

function offeringIdsForInstructor(person, offerings = OFFERINGS) {
    if (!person) return [];

    const personId = normalizeId(person.id);
    const validIds = new Set(offerings.map((offering) => normalizeId(offering.id)).filter(Boolean));
    const nameToId = new Map(
        offerings
            .filter((offering) => normalizeId(offering.id) && offering.name)
            .map((offering) => [offering.name.trim().toLowerCase(), normalizeId(offering.id)])
    );

    const matched = new Set();

    if (Array.isArray(person.offeringIds)) {
        person.offeringIds.forEach((id) => {
            const normalized = normalizeId(id);
            if (validIds.has(normalized)) matched.add(normalized);
        });
    }

    if (personId) {
        offerings.forEach((offering) => {
            const offeringId = normalizeId(offering.id);
            const ids = Array.isArray(offering.instructorIds) ? offering.instructorIds.map(normalizeId) : [];
            if (validIds.has(offeringId) && ids.includes(personId)) {
                matched.add(offeringId);
            }
        });
    }

    if (typeof person.offerings === "string" && person.offerings.trim()) {
        person.offerings
            .split(/[,;\n]+/)
            .map((part) => part.trim().toLowerCase())
            .filter(Boolean)
            .forEach((name) => {
                const offeringId = nameToId.get(name);
                if (offeringId) matched.add(offeringId);
            });
    }

    return [...matched];
}

export function instructorsFor(offering, instructors = []) {
    if (!offering || !Array.isArray(instructors)) return [];
    const offeringId = normalizeId(offering.id);
    const directIds = new Set(
        Array.isArray(offering.instructorIds) ? offering.instructorIds.map(normalizeId).filter(Boolean) : []
    );

    return instructors.filter((person) => {
        const personId = normalizeId(person?.id);
        if (!personId) return false;
        if (directIds.has(personId)) return true;
        return offeringId && offeringIdsForInstructor(person, [offering]).includes(offeringId);
    });
}

export function offeringsFor(person, offerings = OFFERINGS) {
    if (!person || !Array.isArray(offerings)) return [];
    const byId = new Map(
        offerings
            .map((offering) => [normalizeId(offering.id), offering])
            .filter(([id]) => Boolean(id))
    );

    return offeringIdsForInstructor(person, offerings)
        .map((id) => byId.get(id))
        .filter(Boolean);
}

export async function loadApprovedInstructors(signal) {
    const response = await fetch("/api/instructors", {
        headers: { Accept: "application/json" },
        signal
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(body?.error || "Instructor profiles could not be loaded.");
    }
    return Array.isArray(body) ? body : [];
}

const PRIVATE_KEYS = ["email", "phone", "password", "token", "address"];

export function findDataProblems(instructors = []) {
    const problems = [];
    const check = (label, records) => {
        const seen = new Set();
        records.forEach((record) => {
            const id = normalizeId(record?.id);
            if (!id) problems.push(`${label}: no record for id`);
            else if (seen.has(id)) problems.push(`${label}: duplicate id "${id}"`);
            seen.add(id);
            PRIVATE_KEYS.forEach((key) => {
                if (record && key in record) problems.push(`${label} "${id}": remove private field "${key}"`);
            });
        });
    };

    check("offering", OFFERINGS);
    if (instructors.length) check("instructor", instructors);

    return problems;
}

if (import.meta.env?.DEV) {
    const problems = findDataProblems();
    if (problems.length) console.warn("About Us data problems:", problems);
}
