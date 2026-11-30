/**
 * Reports what one client loads at boot, and how long each part takes.
 */

import { freezeDeep } from "./freeze-helpers.mjs";

/** Delay before the report prints, in ms. Canvas draw and texture fetches finish after `ready`. */
const REPORT_DELAY_MS = 1500;
const READY_LABEL = "Game#ready (hook)";

/** Shortest step the report lists, in ms. Shorter steps are counted instead of printed. */
const MIN_SPAN_MS = 5;

/** Empty cells left and right of a banner line. */
const BANNER_PADDING = 2;

/**
 * One measured step.
 *
 * @typedef {object} LoadSpan
 * @property {string} label Report label.

 * @property {number} startMs Clock time when the call began.
 * @property {number|null} endMs Clock time when the call settled. Null while open.
 * @property {number} durationMs Whole span time. Zero while open.
 */

/**
 * Byte counts for one session load.
 *
 * @typedef {object} LoadFacts
 * @property {number} dataBytes World document bytes, read from `#source`.
 * @property {Array<{name: string, count: number, kb: number, cached: number}>} collections Sizes by collection.
 * @property {number} packsCount Packs in the world.
 * @property {number} packsDocs Pack documents this client read.
 * @property {number} docBytes Pack document bytes.
 * @property {number} packIndexBytes Pack index bytes.
 * @property {number} packIndexEntries Names listed across all pack indexes.
 * @property {number} fileCount Files fetched before ready.
 * @property {number} fileTransferBytes Bytes moved for those files.
 * @property {FileWindow[]} fileGroups One entry per file kind.
 */

/**
 * One kind of fetched file.
 *
 * @typedef {{count: number, bytes: number, ms: number}} FileWindow
 */

/**
 * Everything the report prints.
 *
 * @typedef {object} SessionReport
 * @property {string[]} missing Steps whose Foundry method was not found.
 * @property {number} bootStart Time the document load began.
 * @property {number} readyMs Time the world became ready.
 * @property {LoadSpan[]} spans Measured steps.
 * @property {LoadFacts} facts Byte counts.
 */

/**
 * Methods that make a client ready. Verified against Foundry 14.371 prototypes.
 * The report prints each step as `Owner#key`, so a line here matches a CPU profile entry.
 */
const CORE_STEPS = freezeDeep([
    { owner: "Game", key: "setupPackages" },
    { owner: "Game", key: "initializeConfig" },
    { owner: "Game", key: "initializeDocuments" },
    { owner: "Game", key: "initializePacks" },
    { owner: "Game", key: "initializeTrees" },
    { owner: "Game", key: "initializeRTC" },
    { owner: "Game", key: "initializeUI" },
    { owner: "Game", key: "initializeCanvas" },
    { owner: "Game", key: "initializeKeyboard" },
    { owner: "Game", key: "initializeMouse" },
    { owner: "Game", key: "initializeGamepads" },
    { owner: "Game", key: "activateSocketListeners" },
    { owner: "Game", key: "setupGame" },
    { owner: "Game", key: "initialize" },
    { owner: "Game", key: "_initializeView" },
    { owner: "Canvas", key: "draw" },
]);

/** Resolves the prototype that owns a wrapped method. Keep each lookup namespaced. */
const OWNERS = Object.freeze({
    Game: () => foundry.Game?.prototype,
    Canvas: () => foundry.canvas.Canvas?.prototype,
});

/** Values the report reads, so a partial report still prints. */
const DEFAULT_FACTS = freezeDeep({
    dataBytes: 0,
    collections: [],
    packsCount: 0,
    packsDocs: 0,
    docBytes: 0,
    packIndexBytes: 0,
    packIndexEntries: 0,
    fileCount: 0,
    fileTransferBytes: 0,
    fileGroups: [],
});

/** File name endings the report counts as art. Query strings are stripped first. */
const MEDIA_FILE = /\.(png|jpe?g|webp|avif|gif|svg|webm|mp4|m4a|mp3|ogg)$/i;

/** File groups for the report, in print order. The last group catches the rest. */
const FILE_CATEGORIES = freezeDeep([
    { label: "Scripts", test: (entry) => entry.initiatorType === "script" },
    { label: "Styles", test: (entry) => entry.initiatorType === "css" || entry.initiatorType === "link" },
    { label: "Images", test: (entry) => entry.initiatorType === "img" || isMediaEntry(entry) },
    { label: "Other", test: () => true },
]);

/** Game accessors to size. Foundry loads others, but these dominate a payload. */
const REPORTED_COLLECTIONS = Object.freeze([
    "actors",
    "items",
    "journal",
    "scenes",
    "macros",
    "tables",
    "playlists",
    "combats",
    "folders",
    "messages",
]);

/**
 * Return the session clock.
 *
 * @returns {number} Milliseconds since navigation start.
 */
function nowMs() {
    return performance.now();
}

/**
 * Serialize a value and measure it.
 *
 * @param {unknown} value Value to serialize.
 *
 * @returns {number} Byte length, or zero when absent or not serializable.
 */
function jsonBytes(value) {
    if (value === undefined || value === null) {
        return 0;
    }
    try {
        return new TextEncoder().encode(JSON.stringify(value)).length;
    } catch {
        return 0;
    }
}

/**
 * Size a list of documents. `#source` holds the data as received, so prefer it over toObject.
 *
 * @param {object[]} docs Documents to measure.
 *
 * @returns {{count: number, kb: number, cached: number}} Count, bytes, and built count.
 */
function sizeDocs(docs) {
    let kb = 0;
    let cached = 0;
    for (const doc of docs) {
        kb += jsonBytes(doc?._source ?? doc?.toObject?.());
        if (doc?._initialized) {
            cached += 1;
        }
    }
    return { count: docs.length, kb, cached };
}

/**
 * Tell whether a file name is image or audio art.
 *
 * @param {PerformanceResourceTiming} entry Resource entry to test.
 *
 * @returns {boolean} True when the file name ends in an art extension.
 */
function isMediaEntry(entry) {
    return MEDIA_FILE.test((entry.name ?? "").split("?")[0]);
}

/**
 * Total file entries, and span the window they cover. Downloads overlap, so the window is not
 * a sum of transfer times.
 *
 * @param {PerformanceResourceTiming[]} entries Resource entries to total.
 *
 * @returns {{count: number, bytes: number, ms: number}} Count, bytes, and window length.
 */
function windowOf(entries) {
    let bytes = 0;
    let start = Infinity;
    let end = 0;
    for (const entry of entries) {
        bytes += entry.transferSize ?? 0;
        start = Math.min(start, entry.startTime);
        end = Math.max(end, entry.responseEnd);
    }
    return { count: entries.length, bytes, ms: entries.length > 0 ? end - start : 0 };
}

/**
 * Format a duration.
 *
 * @param {number} ms Duration in milliseconds.
 *
 * @returns {string} Seconds above one second, otherwise whole milliseconds.
 */
function formatDuration(ms) {
    const value = Number.isFinite(ms) ? Math.max(0, ms) : 0;
    return value >= 1000 ? `${(value / 1000).toFixed(2)}s` : `${value.toFixed(0)}ms`;
}

/**
 * Format a byte count.
 *
 * @param {number} bytes Byte count.
 *
 * @returns {string} Megabytes above 1024k, otherwise rounded kilobytes.
 */
function formatBytes(bytes) {
    const kb = (Number.isFinite(bytes) ? bytes : 0) / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)}k`;
}

/** Record boot spans and boot byte counts for one client session. */
export class SessionPerformance {
    installed = false;
    reported = false;
    bootStart = 0;
    readyAt = 0;
    /** @type {LoadSpan[]} */
    spans = [];
    /** @type {string[]} */
    missing = [];
    #byLabel = new Map();

    /**
     * Wrap the boot methods and record spans. Call once, before Foundry runs them.
     * The wrapper installs as this module evaluates, so run time needs no call.
     */
    install() {
        if (this.installed) {
            return;
        }

        this.installed = true;
        this.bootStart = performance.getEntriesByType("navigation")[0]?.startTime ?? 0;

        for (const step of CORE_STEPS) {
            this.#wrap(OWNERS[step.owner]?.(), step.key, `${step.owner}#${step.key}`);
        }

        Hooks.once("ready", () => {
            this.readyAt = nowMs();
            this.#closeSpan(this.#openSpan(READY_LABEL));
            // Wait out late work: canvas draw, texture fetches, and other packages' ready handlers.
            setTimeout(() => announceSessionLoad(this), REPORT_DELAY_MS);
        });
    }

    /**
     * Start a span for work outside the wrapped Foundry methods.
     *
     * @param {string} label Report label.
     *
     * @returns {LoadSpan} The open span.
     */
    beginSpan(label) {
        return this.#openSpan(label);
    }

    /**
     * Close the open span for this label. Does nothing when no span is open.
     *
     * @param {string} label Report label.
     */
    endSpan(label) {
        const open = this.#byLabel.get(label);
        if (open) {
            this.#closeSpan(open);
        }
    }

    /**
     * Build the load report for the current session.
     *
     * @returns {SessionReport} Report data.
     */
    report() {
        return {
            missing: [...this.missing],
            bootStart: this.bootStart,
            readyMs: this.readyAt || nowMs(),
            spans: this.spans.map((span) => ({ ...span })),
            facts: this.#collectFacts(this.readyAt || nowMs()),
        };
    }

    /**
     * Size the world document set, in the shape this client received.
     *
     * @returns {{dataBytes: number, collections: object[]}}
     *   Total bytes, and sizes by collection, largest first.
     */
    #documentFacts() {
        const collections = [];
        let dataBytes = 0;
        for (const name of REPORTED_COLLECTIONS) {
            const contents = game?.[name]?.contents;
            if (Array.isArray(contents)) {
                const sized = sizeDocs(contents);
                dataBytes += sized.kb;
                collections.push({ name, ...sized });
            }
        }
        collections.sort((a, b) => b.kb - a.kb);
        return { dataBytes, collections };
    }

    /**
     * Size the pack index of every pack, and the pack documents this client read.
     *
     * The index is the small list of document names in a pack. Foundry fetches it for every pack
     * at boot, before any document opens.
     *
     * @returns {LoadFacts} The pack part of the facts.
     */
    #packFacts() {
        const packs = game?.packs?.contents ?? [];
        let docs = 0;
        let docBytes = 0;
        let packIndexBytes = 0;
        let packIndexEntries = 0;
        for (const pack of packs) {
            if (pack?.documents) {
                docs += pack.documents.length;
                docBytes += sizeDocs(pack.documents).kb;
            }
            packIndexBytes += jsonBytes(pack?.index);
            packIndexEntries += pack?.index?.size ?? pack?.index?.contents?.length ?? 0;
        }
        return { packsCount: packs.length, packsDocs: docs, docBytes, packIndexBytes, packIndexEntries };
    }

    /**
     * Size file fetches that finished before the world was ready, grouped by kind.
     *
     * @param {number} readyMs Time when the world became ready.
     *
     * @returns {LoadFacts} The file part of the facts.
     */
    #fileFacts(readyMs) {
        const boot = performance.getEntriesByType("resource").filter((entry) => entry.responseEnd <= readyMs);
        const claimed = new Set();
        const fileGroups = [];
        for (const category of FILE_CATEGORIES) {
            const entries = boot.filter((entry) => !claimed.has(entry) && category.test(entry));
            for (const entry of entries) {
                claimed.add(entry);
            }
            if (entries.length > 0) {
                fileGroups.push({ label: category.label, ...windowOf(entries) });
            }
        }
        const total = windowOf(boot);
        return { fileCount: total.count, fileTransferBytes: total.bytes, fileGroups };
    }

    /**
     * Collect every byte count for the report.
     *
     * @param {number} readyMs Time when the world became ready.
     *
     * @returns {object} All facts the report reads.
     */
    #collectFacts(readyMs) {
        return { ...this.#documentFacts(), ...this.#packFacts(), ...this.#fileFacts(readyMs) };
    }

    /**
     * Record a step as started now.
     *
     * @param {string} label Report label.
     *
     * @returns {LoadSpan} The open span.
     */
    #openSpan(label) {
        const span = { label, startMs: nowMs(), endMs: null, durationMs: 0 };
        this.spans.push(span);
        this.#byLabel.set(label, span);
        return span;
    }

    /**
     * Close a span. Ignores an already closed span.
     *
     * @param {LoadSpan} span Span to close.
     */
    #closeSpan(span) {
        if (span.endMs !== null) {
            return;
        }
        span.endMs = nowMs();
        span.durationMs = span.endMs - span.startMs;
    }

    /**
     * Replace one method with a wrapper that records a span.
     *
     * A sync return closes the span now. A promise closes it when it settles. A missing method is
     * recorded as a missing step, so a Foundry rename is visible and harmless.
     *
     * @param {object|undefined} target Prototype that owns the method.
     * @param {string} key Method name.
     * @param {string} label Report label, in `Owner#key` form.
     */
    #wrap(target, key, label) {
        const original = target?.[key];
        if (typeof original !== "function") {
            this.missing.push(label);
            return;
        }
        const recorder = this;
        const wrapped = function sessionPerformanceWrap(...args) {
            const span = recorder.#openSpan(label);
            const close = () => recorder.#closeSpan(span);
            let result;
            try {
                result = original.apply(this, args);
            } catch (error) {
                close();
                throw error;
            }
            if (!(result instanceof Promise)) {
                close();
                return result;
            }
            return result.then(
                (value) => {
                    close();
                    return value;
                },
                (error) => {
                    close();
                    throw error;
                },
            );
        };
        Object.defineProperty(wrapped, "name", { value: original.name ?? key });
        target[key] = wrapped;
    }
}

/**
 * Build one line per step, in start order. Steps shorter than MIN_SPAN_MS are counted, not
 * listed. Overlaps stay visible as overlapping start times, which is what the boot really does.
 *
 * @param {LoadSpan[]} spans Spans to print.
 *
 * @returns {string[]} Lines in print order.
 */
function timingLines(spans) {
    const lines = [];
    let skipped = 0;
    for (const span of [...spans].sort((a, b) => a.startMs - b.startMs)) {
        if (span.durationMs < MIN_SPAN_MS) {
            skipped += 1;
            continue;
        }
        const open = span.endMs === null ? " (still open)" : "";
        lines.push(`${span.label} — ${formatDuration(span.durationMs)}${open}`);
    }
    if (skipped > 0) {
        lines.push(`${skipped} steps under ${MIN_SPAN_MS}ms`);
    }
    return lines;
}

/**
 * Build the lines for data the server sent.
 *
 * @param {LoadFacts} facts Facts merged with the defaults.
 *
 * @returns {string[]} Lines in print order.
 */
function serverLines(facts) {
    const docs = facts.collections.reduce((sum, collection) => sum + collection.count, 0);
    const lines = [`World documents: ${formatBytes(facts.dataBytes)} (docs ${docs}, stored data)`];
    for (const collection of facts.collections) {
        if (collection.kb > 0) {
            lines.push(`  ${collection.name}: ${formatBytes(collection.kb)} (docs ${collection.count})`);
        }
    }
    const indexCounts = `packs ${facts.packsCount}, names ${facts.packIndexEntries}`;
    lines.push(`Pack indexes: ${formatBytes(facts.packIndexBytes)} (${indexCounts})`);
    if (facts.packsDocs > 0) {
        lines.push(`Pack documents: ${formatBytes(facts.docBytes)} (docs ${facts.packsDocs})`);
    }
    return lines;
}

/**
 * Build the lines for files the browser fetched.
 *
 * @param {LoadFacts} facts Facts merged with the defaults.
 *
 * @returns {string[]} One line per file group.
 */
function fileLines(facts) {
    return facts.fileGroups.map(
        (group) =>
            `${group.label}: ${formatBytes(group.bytes)} (files ${group.count}, took ${formatDuration(group.ms)})`,
    );
}

/**
 * Build the banner: system title, then versions, centred between two rules. The widest line sets
 * the banner width, so every line keeps equal padding left and right.
 *
 * @returns {string} Four banner lines.
 */
function bannerLines() {
    const lines = [
        `${game.system?.title} — session load`,
        `Foundry ${game.release?.version} · system ${game.system?.version}`,
    ];
    const width = Math.max(...lines.map((line) => line.length)) + BANNER_PADDING * 2;
    const centred = lines.map((line) => " ".repeat(Math.floor((width - line.length) / 2)) + line);
    const rule = "═".repeat(width);
    return [rule, ...centred, rule].join("\n");
}

/**
 * Build the report header and its three sections.
 *
 * @param {SessionReport} report Report data.
 *
 * @returns {{header: string, sections: Array<{title: string, lines: string[]}>}} Banner and section blocks.
 */
export function sessionLoadSections(report) {
    const facts = { ...DEFAULT_FACTS, ...report.facts };
    const toReady = Math.max(0, (report.readyMs ?? 0) - report.bootStart);
    const times = timingLines(report.spans);
    const starts = report.spans.map((span) => span.startMs);
    const first = starts.length > 0 ? Math.min(...starts) : report.bootStart;
    const before = Math.max(0, first - report.bootStart);
    times.push(`Before the first step: ${formatDuration(before)} (page load, script parse)`);
    if (report.missing?.length > 0) {
        times.push(`Steps not found: ${report.missing.join(", ")}`);
    }
    const serverBytes = facts.dataBytes + facts.packIndexBytes;
    return {
        header: bannerLines(),
        sections: [
            { title: `Loaded from the server (${formatBytes(serverBytes)})`, lines: serverLines(facts) },
            { title: `Fetched as files (${formatBytes(facts.fileTransferBytes)})`, lines: fileLines(facts) },
            { title: `Where the time went (${formatDuration(toReady)})`, lines: times },
        ],
    };
}

/**
 * Print the header, then one collapsed console group per section.
 *
 * @param {SessionReport} report Report data from `SessionPerformance#report()`.
 */
export function logSessionLoad(report) {
    const { header, sections } = sessionLoadSections(report);
    console.info(header);
    for (const section of sections) {
        console.groupCollapsed(section.title);
        for (const line of section.lines) {
            console.info(line);
        }
        console.groupEnd();
    }
}

/** Singleton recorder. It wraps the boot methods as this module evaluates. */
export const sessionPerformance = new SessionPerformance();
sessionPerformance.install();

/**
 * Log the session report, once per session. Call after the world is ready.
 *
 * @param {SessionPerformance} [recorder] Recorder to report. Defaults to the singleton.
 *
 * @returns {boolean} True when this call logged the report.
 */
export function announceSessionLoad(recorder = sessionPerformance) {
    if (recorder.readyAt <= 0 || recorder.reported) {
        return false;
    }
    recorder.reported = true;
    logSessionLoad(recorder.report());
    return true;
}
