/**
 * Reports what one client loads at boot, and how long each part takes for the system only.
 */

import { freezeDeep } from "./freeze-helpers.mjs";

/** Delay before the report prints, in ms. Canvas draw and texture fetches finish after `ready`. */
const REPORT_DELAY_MS = 3000;

/**
 * Lifecycle hooks the report times, in fire order.
 */
const HOOK_MARKS = freezeDeep([
    { hook: "init", note: "scripts, world data, packages" },
    { hook: "setup", note: "world documents built" },
    { hook: "canvasInit", note: "interface built" },
    { hook: "canvasReady", note: "canvas and tokens drawn" },
    { hook: "ready", note: "late ready handlers" },
]);

/** When each lifecycle hook fired, in fire order. */
const marks = [];

/** Time the world became ready. Zero until the ready hook runs. */
let readyAt = 0;

// Register while this module evaluates, so no hook can fire before its listener exists.
for (const entry of HOOK_MARKS) {
    Hooks.once(entry.hook, () => {
        marks.push({ label: entry.hook, atMs: performance.now() });
    });
}

Hooks.once("ready", () => {
    readyAt = performance.now();
    // Wait out late work: texture fetches and other packages' ready handlers.
    setTimeout(log, REPORT_DELAY_MS);
});

/**
 * When one lifecycle hook fired.
 *
 * @typedef {object} HookMark
 * @property {string} label Hook name.

 * @property {number} atMs Clock time when the hook fired.
 */

/**
 * Byte counts for one session load.
 *
 * @typedef {object} LoadFacts
 * @property {number} dataBytes World document bytes, read from `#source`.
 * @property {Array<{name: string, count: number, kb: number}>} collections Sizes by collection.
 * @property {number} packsCount Packs in the world.
 * @property {number} packsDocs Pack documents this client read.
 * @property {number} docBytes Pack document bytes.
 * @property {number} packIndexBytes Pack index bytes.
 * @property {number} packIndexEntries Names listed across all pack indexes.
 * @property {number} fileTransferBytes Bytes moved for those files.
 * @property {FileGroup[]} fileGroups One entry per file kind.
 */

/**
 * One kind of fetched file.
 *
 * @typedef {{count: number, bytes: number}} FileGroup
 */

/**
 * Everything the report prints.
 *
 * @typedef {object} SessionReport
 * @property {number} domLoadedMs Time the browser finished the document.
 * @property {number} readyMs Time the world became ready.
 * @property {HookMark[]} marks When each lifecycle hook fired.
 * @property {LoadFacts} facts Byte counts.
 */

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
 * @returns {{count: number, kb: number}} Document count and bytes.
 */
function sizeDocs(docs) {
    let kb = 0;

    for (const doc of docs) {
        kb += jsonBytes(doc?._source ?? doc?.toObject?.());
    }

    return { count: docs.length, kb };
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
 * Total the files an entry list holds. Transfer size counts bytes off the wire, so a cached
 * response reports zero.
 *
 * @param {PerformanceResourceTiming[]} entries Resource entries to total.
 *
 * @returns {{count: number, bytes: number}} File count and bytes moved.
 */
function fileTotals(entries) {
    let bytes = 0;

    for (const entry of entries) {
        bytes += entry.transferSize ?? 0;
    }

    return { count: entries.length, bytes };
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

/**
 * Print the title and version lines, then one collapsed console group per report section.
 */
function log() {
    console.info(`${game.system?.title} — session load`);
    console.info(`Foundry ${game.release?.version} · system ${game.system?.version}`);

    for (const section of sessionLoadSections(report())) {
        console.groupCollapsed(section.title);

        for (const line of section.lines) {
            console.info(line);
        }

        console.groupEnd();
    }
}

/**
 * Build the load report for the current session.
 *
 * @returns {SessionReport} Report data.
 */
function report() {
    const readyMs = readyAt || performance.now();

    return {
        // Read here, not at module load: the navigation entry reports zero while parsing is ahead.
        domLoadedMs: performance.getEntriesByType("navigation")[0]?.domContentLoadedEventEnd ?? 0,
        readyMs,
        marks: marks.map((mark) => ({ ...mark })),
        facts: collectFacts(readyMs),
    };
}

/**
 * Size the world document set, in the shape this client received.
 *
 * @returns {{dataBytes: number, collections: object[]}}
 *   Total bytes, and sizes by collection, largest first.
 */
function documentFacts() {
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
function packFacts() {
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
function fileFacts(readyMs) {
    const boot = performance.getEntriesByType("resource").filter((entry) => entry.responseEnd <= readyMs);
    const claimed = new Set();
    const fileGroups = [];
    for (const category of FILE_CATEGORIES) {
        const entries = boot.filter((entry) => !claimed.has(entry) && category.test(entry));
        for (const entry of entries) {
            claimed.add(entry);
        }
        if (entries.length > 0) {
            fileGroups.push({ label: category.label, ...fileTotals(entries) });
        }
    }
    const total = fileTotals(boot);

    return { fileTransferBytes: total.bytes, fileGroups };
}

/**
 * Collect every byte count for the report.
 *
 * @param {number} readyMs Time when the world became ready.
 *
 * @returns {LoadFacts} All facts the report reads.
 */
function collectFacts(readyMs) {
    return { ...documentFacts(), ...packFacts(), ...fileFacts(readyMs) };
}

/**
 * Build one line per interval between lifecycle marks, in fire order. An interval is left out when
 * the hook that ends it never fired.
 *
 * @param {HookMark[]} marks Marks that fired.
 * @param {number} domLoadedMs Time the browser finished the document.
 *
 * @returns {string[]} Lines in print order.
 */
function hookLines(marks, domLoadedMs) {
    const lines = [];

    let from = 0;
    let fromLabel = "page load";

    if (domLoadedMs > 0) {
        lines.push(`page load → browser document (${formatDuration(domLoadedMs)})`);
        from = domLoadedMs;
        fromLabel = "domContentLoaded";
    }

    for (const expected of HOOK_MARKS) {
        const fired = marks.find((mark) => mark.label === expected.hook);

        if (!fired) {
            continue;
        }

        const interval = formatDuration(fired.atMs - from);
        lines.push(`${fromLabel} → ${expected.hook}: ${interval} (${expected.note})`);
        from = fired.atMs;
        fromLabel = expected.hook;
    }

    return lines;
}

/**
 * Build the lines for data the server sent.
 *
 * @param {LoadFacts} facts Facts the report collected.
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
 * @param {LoadFacts} facts Facts the report collected.
 *
 * @returns {string[]} One line per file group.
 */
function fileLines(facts) {
    return facts.fileGroups.map((group) => `${group.label}: ${formatBytes(group.bytes)} (files ${group.count})`);
}

/**
 * Build the three report sections.
 *
 * @param {SessionReport} report Report data.
 *
 * @returns {Array<{title: string, lines: string[]}>} Sections in print order.
 */
function sessionLoadSections(report) {
    const facts = report.facts;
    const times = hookLines(report.marks, report.domLoadedMs);
    const serverBytes = facts.dataBytes + facts.packIndexBytes;

    return [
        { title: `Loaded from the server (${formatBytes(serverBytes)})`, lines: serverLines(facts) },
        { title: `Fetched as files (${formatBytes(facts.fileTransferBytes)})`, lines: fileLines(facts) },
        { title: `Where the time went (${formatDuration(report.readyMs)})`, lines: times },
    ];
}
