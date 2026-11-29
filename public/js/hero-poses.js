const layer = document.querySelector(".hero-poses");
const toggle = document.querySelector(".hero-motion-toggle");

const poses = [
    "tree", "warrior-ii", "triangle", "low-lunge",
    "dancer", "downward-dog", "easy-seat", "cobra"
];
const colors = [
    "var(--color-blue)",
    "var(--color-green)",
    "#00a9c7",
    "#7849d7",
    "#e54486",
    "#ef842c",
    "#dba91b"
];
const sizes = [
    "clamp(62px, 8vw, 112px)",
    "clamp(85px, 12vw, 165px)",
    "clamp(102px, 16vw, 206px)",
    "clamp(112px, 19vw, 240px)"
];

function shuffle(items) {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

function makePicker(items) {
    let remaining = [];
    let previous;

    return () => {
        if (!remaining.length) {
            remaining = shuffle(items);
            if (remaining.at(-1) === previous) {
                remaining.unshift(remaining.pop());
            }
        }

        previous = remaining.pop();
        return previous;
    };
}

if (layer && toggle) {
    const shuffledSizes = shuffle(sizes);
    const passes = ["hero-pose-pass-fast", "hero-pose-pass-medium", "hero-pose-pass-slow"];
    const nextPose = makePicker(poses);
    const nextColor = makePicker(colors);

    function updateAppearance(silhouette) {
        silhouette.style.setProperty("--pose", `url("/images/yoga/${nextPose()}.svg")`);
        silhouette.style.setProperty("--pose-color", nextColor());
    }

    const tracks = Array.from({ length: 12 }, (_, index) => {
        const silhouette = document.createElement("span");
        silhouette.style.setProperty("--pose-size", shuffledSizes[index % sizes.length]);

        silhouette.addEventListener("animationiteration", () => {
            if (!layer.hasAttribute("data-resizing") && silhouette.offsetWidth) {
                updateAppearance(silhouette);
            }
        });

        layer.append(silhouette);
        return silhouette;
    });

    function startTracks() {
        const width = layer.clientWidth;
        const visibleTracks = tracks.filter(silhouette => silhouette.offsetWidth > 0);
        if (!width || !visibleTracks.length) return;

        // Equal launch spacing, with different travel times within each loop.
        const duration = (width + 160) * 15 / 1600;
        const stagger = duration / visibleTracks.length;
        const speedOrder = shuffle(passes);

        visibleTracks.forEach((silhouette, index) => {
            updateAppearance(silhouette);
            silhouette.style.setProperty("--pose-animation", speedOrder[index % passes.length]);
            silhouette.style.setProperty("--pose-duration", `${duration}s`);
            silhouette.style.setProperty("--pose-delay", `${-(visibleTracks.length - index - 0.5) * stagger}s`);
        });
    }

    let lastWidth = layer.clientWidth;
    let resizeTimer;
    startTracks();

    const observer = new ResizeObserver(() => {
        const width = layer.clientWidth;
        if (width === lastWidth) return;
        lastWidth = width;

        layer.setAttribute("data-resizing", "");
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            startTracks();
            layer.removeAttribute("data-resizing");
        }, 200);
    });
    observer.observe(layer);

    toggle.hidden = false;
    toggle.addEventListener("click", () => {
        const paused = layer.toggleAttribute("data-paused");
        toggle.textContent = paused ? "Resume background motion" : "Pause background motion";
    });
}
