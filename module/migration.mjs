/**
 * Warning: keep this module self-contained.
 *
 * A migration must apply the rules of the version it belongs to. Code outside this module keeps changing.
 * A shared helper that changes later would silently change what an old migration does, so a world migrating
 * from an old version would get behaviour that version never had.
 *
 * So do not import behaviour from outside this module. Copy what the step needs, and name the copy after
 * the version that froze it, for example `linkedTokenDocuments_5_0_4`. Name the live helper the copy came
 * from in its comment, so a reader can compare the two. Keep the copy unchanged when the live helper moves
 * on, and add a new copy for the new version instead.
 *
 */
import { migrateCombatsToSingleCombatantTracker } from "./combat-single.mjs"; // FIXME: This implementation needs to be in this file.
import { CreateHeroCompendiums } from "./heroCompendiums.mjs"; // Always want to create compendia for this version of software.
import { HeroItemCharacteristic } from "./item/HeroSystem6eTypeDataModels.mjs"; // This import is dodgy but is fine if only using for a type and not properties.
import { HeroProgressBar } from "./utility/progress-bar.mjs"; // Always want to use the progress bar for this version of software.

const { Item } = foundry.documents;

// Signal to migration code that this object has changed and needs to be persisted to the DB
const needToPersistToDb = "persistMigrationToDb";

export function tagObjectForPersistence(source) {
    // Notice that this value is never saved to the database
    const needToCommitMigrationToDbField = `flags.${game.system.id}.${needToPersistToDb}`;
    foundry.utils.setProperty(source, needToCommitMigrationToDbField, true);
}

/**
 * Update payload that force-replaces each field in forcedFields (skipping the default
 * recursive merge), with otherFields merged normally.
 *
 * NOTE: This is a copy of a function available elsewhere to ensure migrations continue to remain
 *       functionally the same always.
 *
 * @param {object} forcedFields - Map of field name (unprefixed) to replacement value
 * @param {object} [otherFields={}]
 * @returns {object}
 */
function forceReplaceFields_ForMigration(forcedFields, otherFields = {}) {
    const payload = { ...otherFields };
    for (const [key, value] of Object.entries(forcedFields)) {
        payload[key] = foundry.data.operators.ForcedReplacement.create(value);
    }
    return payload;
}

/**
 * Returns all unlinked tokens in the game
 *
 * @returns {HeroSystem6eTokenDocument[]}
 */
export function getActorsFromUnlinkedTokensInGame() {
    return game.scenes.contents
        .map((scene) => scene.tokens.filter((token) => token.actor && !token.actorLink).map((t) => t.actor))
        .flat()
        .filter(Boolean);
}

/**
 * Get all actors listed in the Actor tab
 *
 * @returns {HeroSystem6eActor[]}
 */
export function getSideBarActorsInGame() {
    return game.actors.contents;
}

function getAllActorsInGame() {
    return [...getSideBarActorsInGame(), ...getActorsFromUnlinkedTokensInGame()];
}

async function willNotMigrate(lastMigration) {
    // We no longer support migration of things which are too old so that migration doesn't become too complicated.
    // If anything is too old (based on the elements it supports) then we won't update anything. That list is:
    // - Last migrated version is before 3.0.76 which is the last version that had custom migration methods
    if (!foundry.utils.isNewerVersion(lastMigration, "3.0.75")) {
        const message = `<strong>FATAL ERROR</strong><br>The compendia, actors, and items in this world were were created with an older ${game.system.title || game.system.name} version that is no longer supported for automatic migration. Please re-upload everything from HDC or migrate through one, or more, supported versions (3.0.76 - 4.0.5) before upgrading to ${game.system.version}.`;

        const chatData = {
            author: game.user._id,
            style: CONST.CHAT_MESSAGE_STYLES.OTHER,
            content: message,
        };

        await Promise.all([ChatMessage.create(chatData), ui.notifications.error(message)]);

        return true;
    }

    return false;
}

/**
 * Run asyncFn against all elements of the provided queue if:
 *  * a lastMigration isn't provided or if
 *  * the lastMigration < migratesToVersion
 *
 * @param {string} migratesToVersion
 * @param {string} lastMigration
 * @param {Array<Object>} queue
 * @param {string} queueType
 * @param {(queueElement) => Promise<unknown>} asyncFn - Runs once per queued element. Its result is awaited and discarded, so the
 *     value type is unknown. Steps that report progress by returning a value stay valid this way.
 */
async function migrateToVersion(migratesToVersion, lastMigration, queue, queueType, asyncFn) {
    if (!lastMigration || foundry.utils.isNewerVersion(migratesToVersion, lastMigration)) {
        const _start = Date.now();
        const originalTotal = queue.length;
        const migrationProgressBar = new HeroProgressBar(
            `Migrating ${originalTotal} ${queueType} to ${migratesToVersion}`,
            originalTotal + 1,
        );

        while (queue.length > 0) {
            const queueElement = queue.pop();

            migrationProgressBar.advance(
                `Migrating ${queueType} ${originalTotal - queue.length} of ${originalTotal} to ${migratesToVersion}`,
            );

            try {
                await asyncFn(queueElement);
            } catch (error) {
                console.error(
                    `Exception executing migration (${migratesToVersion}) function ${asyncFn.name} with queue (${queue.length}): `,
                    error,
                    queueElement,
                );
            }
        }

        migrationProgressBar.close(`Done migrating ${originalTotal} ${queueType} to ${migratesToVersion}`);

        console.log(
            `%c Took ${Date.now() - _start}ms to migrate to version ${migratesToVersion} ${queueType}`,
            "background: #1111FF; color: #FFFFFF",
        );
    }
}

export async function migrateWorld() {
    // Only the primary GM should be running migrations
    if (!game.users.activeGM?.isSelf) {
        return;
    }

    const lastMigration = game.settings.get(game.system.id, "lastMigration");

    // NOTE: If there has never been a migration then the lastMigration is "1.0.0". We don't need to give a warning in this case
    // as we know that this system was not around then.
    // Newly created worlds have a lastMigration === "1.0.0" and we should CreateHeroCompendiums
    if (lastMigration === "1.0.0") {
        await CreateHeroCompendiums();
        return;
    }

    if (await willNotMigrate(lastMigration)) {
        return;
    }

    // Delete invalidItems from unlinked tokens without actors.
    // Mostly to avoid future errors, not sure why we keep any "delta" from unlinked tokens without actors.
    const tokensWithInvalidItems = game.scenes.contents
        .map((scene) => scene.tokens.filter((t) => !t.actor && t.delta?.items?.invalidDocumentIds.size > 0))
        .flat();
    if (tokensWithInvalidItems.length > 0) {
        const migrationProgressBar = new HeroProgressBar(
            `Deleting invalid items from unlinked tokens`,
            tokensWithInvalidItems.length + 1,
        );
        for (const token of tokensWithInvalidItems) {
            console.debug(`Deleting ${token.delta.items.invalidDocumentIds.size} invalid items from ${token.name}`);
            for (const id of token.delta.items.invalidDocumentIds) {
                try {
                    const item = token.delta.items.getInvalid(id);
                    console.log(item);
                    await item.delete();
                } catch (e) {
                    console.error(e);
                }
            }
            migrationProgressBar.advance(
                `Deleted invalid items from ${token.name} (${tokensWithInvalidItems.length} left)`,
            );
        }
        migrationProgressBar.close(`Done deleting invalid items from unlinked tokens`);
    }

    // Chat Card for GM about new version
    const content = `Version ${
        game.system.version
    } of <a href="https://github.com/dmdorman/hero6e-foundryvtt/blob/main/README.md">${
        game.system.title || game.system.name
    }</a> has been installed. Details about recent changes can be viewed at <a href="https://github.com/dmdorman/hero6e-foundryvtt/blob/main/CHANGELOG.md">CHANGELOG</a>.<br><br>If you find any problems, are missing things, or just would like a feature that is lacking, please report these <a href="https://github.com/dmdorman/hero6e-foundryvtt/issues">HERE</a>.<br><br>Check out our <a href="https://www.youtube.com/channel/UCcmq0WFFNZNhRSGwuEHOgRg">YouTube channel</a>.  There is also a <a href="https://discord.com/channels/609528652878839828/770825017729482772">Discord channel</a> where you can interactively communicate with others using <a href="https://github.com/dmdorman/hero6e-foundryvtt/blob/main/README.md">${
        game.system.title || game.system.name
    }</a>.`;
    const chatData = {
        author: game.user._id,
        style: CONST.CHAT_MESSAGE_STYLES.OTHER,
        content: content,
    };
    await ChatMessage.create(chatData);

    // Create or recreate Compendiums
    await CreateHeroCompendiums();

    // Because migrations are done by {Actor,Item}.migrateData for all the objects, we need to commit those changes to the DB.
    await migrateToVersion(
        game.system.version,
        lastMigration,
        getAllActorsInGame(),
        "commit actor object migration",
        async (actor) => await commitActorAndItemMigrateDataChangesByActor(actor),
    );

    // Migrate items
    await migrateToVersion(
        game.system.version,
        lastMigration,
        Array.from(game.items),
        "commit items collection object migration",
        async (item) => await commitItemsCollectionMigrateDataChanges(item),
    );

    // Migrate maneuvers for all things that have strength (PC, NPC) but ignore Vehicles and automatons since we don't give them free stuff at this point.
    await migrateToVersion(
        "4.0.14",
        lastMigration,
        getAllActorsInGame(),
        "rebuilding all built in maneuvers for PC and NPCs",
        async (actor) => await replaceActorsBuiltInManeuvers(actor),
    );

    await migrateToVersion(
        "4.0.15",
        lastMigration,
        getAllActorsInGame().filter((actor) => actor.type === "automaton"),
        "adding freebees for Automatons",
        async (actor) => await addManeuversForAutomaton(actor),
    );

    await migrateToVersion(
        "4.0.16",
        lastMigration,
        getAllActorsInGame().filter(
            (actor) => actor.system.is5e && (actor.type === "automaton" || actor.type === "pc" || actor.type === "npc"),
        ),
        "adding other attacks for 5e automaton, pc, and npc",
        async (actor) => await addOtherAttacksManeuversForAutomatonPcNpc(actor),
    );

    await migrateToVersion(
        "4.0.26",
        lastMigration,
        getAllActorsInGame(),
        "removing STR placeholder",
        async (actor) => await removeStrengthPlaceholderAndCreateActivePropertyAndRemoveHeroicProperty(actor),
    );

    await migrateToVersion(
        "4.1.0",
        lastMigration,
        getAllActorsInGame(),
        "flag scopes",
        async (actor) => await flagScopes(actor),
    );

    await migrateToVersion(
        "4.1.13",
        lastMigration,
        getAllActorsInGame(),
        "remove placeholder weapon item",
        async (actor) => await removePlaceholderWeaponItem(actor),
    );

    await migrateToVersion(
        "4.2.0",
        lastMigration,
        getAllActorsInGame(),
        "coerce is5e===undefined to boolean value",
        async (actor) => await migrateTo4_2_0(actor),
    );

    await migrateToVersion(
        "4.2.5",
        lastMigration,
        getAllActorsInGame(),
        "edition migration and Overall SKILL LEVELS",
        async (actor) => await migrateTo4_2_5(actor),
    );

    await migrateToVersion(
        "4.2.9",
        lastMigration,
        getAllActorsInGame(),
        "Combat Skill Levels",
        async (actor) => await migrateTo4_2_9(actor),
    );

    await migrateToVersion(
        "4.2.12",
        lastMigration,
        getAllActorsInGame(),
        "Weapon Master",
        async (actor) => await migrateTo4_2_12(actor),
    );

    await migrateToVersion(
        "4.2.14",
        lastMigration,
        getAllActorsInGame(),
        "Combat Skill Levels",
        async (actor) => await migrateTo4_2_14(actor),
    );

    await migrateToVersion(
        "4.2.17",
        lastMigration,
        getAllActorsInGame(),
        "Penalty Skill Levels",
        async (actor) => await migrateTo4_2_17(actor),
    );

    await migrateToVersion(
        "4.2.18",
        lastMigration,
        getAllActorsInGame(),
        "Delete Invalid Item Types",
        async (actor) => await deleteInvalidItems4_2_18(actor),
    );
    await migrateToVersion(
        "4.2.18",
        lastMigration,
        Array.from(game.items.invalidDocumentIds).map((id) => game.items.getInvalid(id)),
        "Delete Invalid Item Types (side bar items)",
        async (item) => await deleteItemsWithInvalidTypesFromSideBar4_2_18(item),
    );
    await migrateToVersion(
        "4.2.18",
        lastMigration,
        getAllActorsInGame(),
        "Maneuvers",
        async (actor) => await migrateActorManeuvers4_2_18(actor),
    );

    await migrateToVersion(
        "4.3.5",
        lastMigration,
        getAllActorsInGame(),
        "Untrained Skill",
        async (actor) => await migrateTo4_3_5(actor),
    );

    await migrateToVersion(
        "4.3.7",
        lastMigration,
        getAllActorsInGame(),
        "preBuildName",
        async (actor) => await migrateTo4_3_7(actor),
    );

    await migrateToVersion(
        "4.3.11", // This is a second pass at 4.0.26
        lastMigration,
        getAllActorsInGame(),
        "Removing STR placeholder",
        async (actor) => await removeStrengthPlaceholderAndCreateActivePropertyAndRemoveHeroicProperty(actor),
    );

    await migrateToVersion(
        "4.3.11", // This is a second pass at 4.1.13
        lastMigration,
        getAllActorsInGame(),
        "Remove placeholder weapon item",
        async (actor) => await removePlaceholderWeaponItem(actor),
    );

    // Strip the recursive self-embedded maneuver dehydration from existing chat messages (see cbbbb44).
    // Only chat messages created before that fix carry the bloat; the fix stops new ones from getting it.
    await migrateToVersion(
        "4.3.15",
        lastMigration,
        [Array.from(game.messages)],
        "Reclaiming space from bloated chat messages",
        async (messages) => await removeDehydratedManeuverItemFromMessages_4_3_15(messages),
    );

    await migrateToVersion(
        "5.0.0",
        lastMigration,
        ["run once"],
        "Migrate hit location settings",
        async () => await migrateHitLocationSettings_5_0_0(),
    );

    // The legacy tracker's per-segment combatants must collapse to one per token
    await migrateToVersion(
        "5.0.0",
        lastMigration,
        ["run once"],
        "Migrate combats to the single combatant tracker",
        async () => await migrateCombatsToSingleCombatantTracker(),
    );

    // 5.0.0 reworked the upload pipeline; every actor should be re-derived from its
    // stored HDC. Queued here, run by the first GM to join (see the ready hook).
    await migrateToVersion(
        "5.0.0",
        lastMigration,
        ["run once"],
        "Queue global HDC reset",
        async () => await game.settings.set(game.system.id, "hdcResetPending", true),
    );

    // 5.0.4 registers a no-movement action, and moves the mode from the token to the actor. A token with no
    // action inherits CONFIG.Token.movement.defaultAction, so a token whose actor cannot move reports the
    // running distance. Record the mode on the actor, then give every token the action that mode maps to.
    await migrateToVersion(
        "5.0.4",
        lastMigration,
        game.scenes.contents.map((scene) => scene.tokens.contents).flat(),
        "Movement action",
        async (token) => await migrateTokenMovementAction_5_0_4(token),
    );

    // 5.0.4 stops giving encumbrance and STR0 penalties to actor types that have no STR.
    await migrateToVersion(
        "5.0.4",
        lastMigration,
        getAllActorsInGame(),
        "STR penalty on actors without STR",
        async (actor) => await removeStrPenaltiesFromTypesWithoutStr_5_0_4(actor),
    );

    // 5.0.5 makes the fullHealth(options) parameter required. A stored macro that still calls
    // fullHealth() now throws on the first option read, so rewrite the call text where it is stored.
    await migrateToVersion(
        "5.0.5",
        lastMigration,
        await getFullHealthMacros_5_0_5(),
        "Update fullHealth macro calls",
        async (entry) => await updateFullHealthMacros_5_0_5(entry),
    );

    // 5.0.7 derives the carried-weight penalty on every load. A stored encumbrance row charges
    // nothing, because the allApplicableEffects override skips it, so delete the rows for every type.
    await migrateToVersion(
        "5.0.7",
        lastMigration,
        getAllActorsInGame(),
        "stored encumbrance effects",
        async (actor) => await removeStoredEncumbranceEffects_5_0_7(actor),
    );

    // 5.0.7 stores a vehicle's height base in CHARACTER_INFO.HEIGHT. Earlier versions held no figure
    // there and answered the Vehicle Size table at prepare, so every vehicle gets the size-0 base once.
    await migrateToVersion(
        "5.0.7",
        lastMigration,
        getAllActorsInGame().filter((actor) => actor.type === "vehicle"),
        "vehicle height base",
        async (actor) => await storeVehicleHeightBase_5_0_7(actor),
    );

    // 5.0.7 builds the size and BASESIZE effects on every allApplicableEffects() walk. Earlier builds
    // stored them, so every actor gets its stored rows swept once.
    await migrateToVersion(
        "5.0.7",
        lastMigration,
        getAllActorsInGame(),
        "stored size effects",
        async (actor) => await removeStoredSizeEffects_5_0_7(actor),
    );

    // Placeholder for notifying GM of items missing XMLID
    // await migrateToVersion(
    //     game.system.version,
    //     lastMigration,
    //     [getAllActorsInGame()],
    //     "items missing XMLID",
    //     async (allActors) => await XMLIDcheck(allActors),
    // );

    await ui.notifications.info(`Migration complete to ${game.system.version}`);

    // async function XMLIDcheck(allActors) {
    //     // loop over all actors and report back

    //     const itemsMissingXMLID = [];
    //     for (const actor of allActors) {
    //         for (const item of actor.items) {
    //             // Check if item is missing XMLID
    //         }
    //     }

    //     // create Messsage dialog
    //     // await response, if user selects DELETE, delete all items missing XMLID
    //     return;
    // }

    // Invalid sidebar Items
    try {
        for (const id of game.items.invalidDocumentIds) {
            const item = game.items.getInvalid(id);
            if (["misc", "attack", "movement", "defense"].includes(item.type)) {
                console.log(item);
                console.warn(`changing ${item.name} type from "${item.type}" to "power"`, item);
                await item.update(
                    forceReplaceFields_ForMigration(
                        { system: item.system },
                        { type: "power", name: `[INVALID] ${item.name}` },
                    ),
                );
            } else {
                console.error("unexpected item.type", item);
            }
            ui.notifications.error(
                `There were ${game.items.invalidDocumentIds.size} items that are no longer supported in the sidebar. These items were re-typed to be POWERs and prefixed with [INVALID]. These items probably won't work.`,
            );
        }
    } catch (e) {
        console.error(e);
    }
}

/**
 * Check if needToPersistToDb has been set for Actor or Item objects. If so, persist.
 * REF: https://discord.com/channels/170995199584108546/811676497965613117/1437162678224162836
 */
async function commitActorAndItemMigrateDataChangesByActor(actor) {
    const itemUpdates = [];

    if (actor.flags[game.system.id]?.[needToPersistToDb]) {
        const { _id, system, flags, type } = actor.toObject();
        delete flags[game.system.id][needToPersistToDb];
        //TODO: what about items that we removed (like the STR placeholder?), not working as intended.
        await actor.update(forceReplaceFields_ForMigration({ system, flags }, { _id, type }));
    }

    for (const item of actor.items) {
        if (item.flags[game.system.id]?.[needToPersistToDb]) {
            const { _id, system, flags, type } = item.toObject();
            delete flags[game.system.id][needToPersistToDb];
            itemUpdates.push(forceReplaceFields_ForMigration({ system, flags }, { _id, type }));
        }
    }

    if (itemUpdates.length > 0) {
        await Item.implementation.updateDocuments(itemUpdates, { parent: actor });
    }
}

/**
 * Check if needToPersistToDb has been set for Item objects in the Items collection.
 * These are items in the sidebar and have no associated actor.
 */
async function commitItemsCollectionMigrateDataChanges(item) {
    if (item.flags[game.system.id]?.[needToPersistToDb]) {
        const { system, flags, type } = item.toObject();
        delete flags[game.system.id][needToPersistToDb];
        await item.update(forceReplaceFields_ForMigration({ system, flags }, { type }));
    }
}

/**
 * The settings will have already been registered so previous boolean values of true or false will have been converted into a "true" or "false" string.
 * Exported for console verification.
 *
 * @returns {Promise}
 */
async function migrateHitLocationSettings_5_0_0() {
    const hitLocationSetting = game.settings.get(game.system.id, "hit locations");
    // "true"/"false" are the stringified pre-5.0.0 Boolean values; the prose
    // strings were written by an early 5.0.0 dev build and match no choice key.
    if (hitLocationSetting === "true" || hitLocationSetting === "Hit Locations Without Sectional Defenses") {
        await game.settings.set(game.system.id, "hit locations", "hitLocationsWithoutSectional");

        const chatData = {
            author: game.user._id,
            style: CONST.CHAT_MESSAGE_STYLES.OTHER,
            content: `The hit location setting has changed. Hit locations are now enabled but the sectional defense is disabled to avoid confusion. If you use sectional defenses in your world, you will want to change this setting.`,
        };

        await ChatMessage.create(chatData);
    } else if (hitLocationSetting === "false" || hitLocationSetting === "No Hit Locations") {
        return game.settings.set(game.system.id, "hit locations", "noHitLocations");
    } else {
        // We already converted so we're good.
    }
}

// Tests the call, so no `g` flag: a global regex carries lastIndex between calls and would skip a hit.
// The `\s*` before the parenthesis covers a hand-typed `.fullHealth ()` or a call broken across lines.
const FULL_HEALTH_CALL_5_0_5 = /\.fullHealth\s*\(\s*\)/;

/**
 * Collect every stored macro that calls fullHealth with no argument.
 *
 * Two copies exist. `game.macros` holds the one the sidebar and the hotbars run. A world compendium
 * holds the copy that feeds new drags onto the bar, and pack documents are absent from `game.macros`,
 * so this reads `game.packs` as well. Module and system packs are read-only from the client, so they
 * stay as authored and get fixed in source instead.
 *
 * @returns {Promise<Array<{pack: CompendiumCollection|null, macro: Macro}>>} One entry per macro that
 *     needs a rewrite. `pack` is null when the world holds the macro.
 */
async function getFullHealthMacros_5_0_5() {
    const entries = game.macros.contents
        .filter((macro) => FULL_HEALTH_CALL_5_0_5.test(macro.command ?? ""))
        .map((macro) => ({ pack: null, macro }));

    for (const pack of game.packs) {
        if (pack.documentName !== "Macro" || pack.metadata.packageType !== "world") {
            continue;
        }

        const macros = await pack.getDocuments();
        for (const macro of macros) {
            if (FULL_HEALTH_CALL_5_0_5.test(macro.command ?? "")) {
                entries.push({ pack, macro });
            }
        }
    }

    return entries;
}

/**
 * Rewrite one stored macro fullHealth() -> fullHealth({})
 *
 * @param {{pack: CompendiumCollection|null, macro: Macro}} entry The macro, plus the world pack that
 *     holds it, or null when the world holds it.
 * @returns {Promise<void>}
 */
async function updateFullHealthMacros_5_0_5({ pack, macro }) {
    const command = macro.command ?? "";
    const migrated = command.replace(/\.fullHealth\s*\(\s*\)/g, ".fullHealth({})");

    if (migrated === command) {
        return;
    }

    const wasLocked = pack?.locked ?? false;
    if (wasLocked) {
        await pack.configure({ locked: false });
    }

    try {
        await macro.update({ command: migrated });
    } finally {
        if (wasLocked) {
            await pack.configure({ locked: true });
        }
    }

    const where = pack ? pack.collection : "world sidebar";
    console.log(`Migration 5.0.5 rewrote the fullHealth call in ${where} / ${macro.name}`);
}

/**
 * Repair every stored macro that calls fullHealth with no argument.
 *
 * The world migration runs the same collector and rewriter through `migrateToVersion`, keyed to 5.0.5.
 * This entry point lets a GM repair macros on demand instead of waiting for the version bump that
 * triggers a migration.
 *
 * @returns {Promise<number>} How many stored macros were rewritten.
 */
export async function updateFullHealthMacros() {
    const entries = await getFullHealthMacros_5_0_5();

    for (const entry of entries) {
        await updateFullHealthMacros_5_0_5(entry);
    }

    return entries.length;
}

/**
 * Flag path that holds the movement mode an actor chose.
 *
 * Copy of `activeMovementFlag` in `module/utility/movement.mjs`, frozen at 5.0.4.
 *
 * @returns {string} The flag path.
 */
function activeMovementFlag_5_0_4() {
    return `flags.${game.system.id}.activeMovement`;
}

/**
 * Return every token linked to an actor, across all scenes.
 *
 * Copy of `linkedTokenDocuments` in `module/utility/movement.mjs`, frozen at 5.0.4. An unlinked token holds
 * its own copy of the actor, so it never appears here.
 *
 * @param {HeroSystem6eActor} actor Actor to look up.
 *
 * @returns {HeroSystem6eTokenDocument[]} The linked tokens.
 */
function linkedTokenDocuments_5_0_4(actor) {
    if (!actor) {
        return [];
    }

    return game.scenes.contents.flatMap((scene) =>
        scene.tokens.filter((token) => token.isLinked && token.actorId === actor.id),
    );
}

/**
 * Update option that keeps a token write from copying its movement action back to the actor.
 *
 * Copy of `withTokenToActorMovementCopySuppressed` in `module/utility/movement.mjs`, frozen at 5.0.4. The
 * token document class reads this key to tell a system write from a player selection. A migration must pass
 * it so the propagation loop stays out of the migration.
 *
 * The key must match the live constant `TOKEN_TO_ACTOR_MOVEMENT_COPY_SUPPRESSED`. Drift costs an extra
 * propagation round per token, and the actor still settles on the right mode, so a stale copy is noisy
 * rather than wrong.
 *
 * @returns {object} Update options for `TokenDocument#update`.
 */
function withTokenToActorMovementCopySuppressed_5_0_4() {
    return { heroSystem6eTokenToActorMovementCopySuppressed: true };
}

/**
 * 6E movement characteristic keys, as 5.0.4 defined them in `CONFIG.HERO.movementPowers6e`. 5E actors add
 * gliding.
 *
 * Hard coded on purpose. A migration must keep the meaning it had the day it shipped, so it must not read
 * configuration a later version changes.
 */
const MOVEMENT_POWER_KEYS_6E_5_0_4 = Object.freeze([
    "extradimensionalmovement",
    "flight",
    "ftl",
    "leaping",
    "running",
    "swimming",
    "swinging",
    "teleportation",
    "tunneling",
]);

/**
 * Record the mode a token moves on, on the actor and on the token.
 *
 * Before 5.0.4 nothing stored a mode on the actor, so an upgrade must put one there.
 *
 * The token write carries `withTokenToActorMovementCopySuppressed_5_0_4`, so the normal propagation stays
 * out of the migration. That loop rewrites every token of the actor, and the migration is about to visit
 * those tokens anyway.
 *
 * A characteristic key is lowercase and a HUD action key is uppercase, so the mode key uppercases into the
 * action. 5.0.4 fixes that mapping, so this step keeps its own copy.
 *
 * Only a world actor records the mode. Foundry routes a write to an unlinked token's actor copy into that
 * token's ActorDelta, so such a write would persist and pin the mode on that one token. It would stop
 * following the world actor, and no player chose that. This step leaves the copy untouched, so the token
 * keeps reading through to the world actor, and keeps its own action when the world actor stores no mode.
 * `actorMovementKey` resolves the distance from the same copy, so it follows the same rule.
 *
 * An actorless token is left alone. No characteristics decide how far it moves, so there is nothing to
 * record and nothing to correct.
 *
 * @param {HeroSystem6eTokenDocument} token Token to migrate.
 *
 * @returns {Promise}
 */
async function migrateTokenMovementAction_5_0_4(token) {
    const actor = token.actor;

    if (!actor) {
        return;
    }

    const movementKey = resolveMovementKey_5_0_4(actor, token);

    const movementFlag = activeMovementFlag_5_0_4();

    if (!actor.isToken && foundry.utils.getProperty(actor, movementFlag) !== movementKey) {
        await actor.update({ [movementFlag]: movementKey });
    }

    const actionKey = movementKey.toUpperCase();

    if (token._source.movementAction !== actionKey) {
        await token.update({ movementAction: actionKey }, withTokenToActorMovementCopySuppressed_5_0_4());
    }
}

/**
 * Return the movement mode an actor holds, taking what the documents already record.
 *
 * Resolution order:
 *
 * 1. A stored key the actor still owns, so a mode written by 5.0.4 or later survives.
 * 2. The action this token already holds, when the actor owns that power. Before 5.0.4 the token was the
 *    only record of a player's selection, so adopting it keeps that choice.
 * 3. The default mode. A character with no selection moves on foot, so running wins when the actor owns it.
 *
 * An actor that owns no movement power resolves to "none", the mode 5.0.4 registers at distance 0.
 *
 * A linked token shares its mode with every token of that actor, so adoption reads all of them. 5.0.4 gives
 * an actor one mode, so when those tokens hold different actions the first one in scene order wins.
 *
 * @param {HeroSystem6eActor} actor Actor to read.
 * @param {HeroSystem6eTokenDocument} token The token the migration reached.
 *
 * @returns {string} A movement characteristic key, or "none".
 */
function resolveMovementKey_5_0_4(actor, token) {
    const ownedKeys = ownedMovementKeys_5_0_4(actor);

    if (ownedKeys.length === 0) {
        return "none";
    }

    // A stored key the actor no longer owns falls through, so a power drained to 0 cannot leave the actor
    // reporting a mode it cannot use.
    const storedKey = foundry.utils.getProperty(actor, activeMovementFlag_5_0_4());

    if (ownedKeys.includes(storedKey)) {
        return storedKey;
    }

    // An unlinked token holds its own copy of the actor, so only that token reads this mode.
    const tokens = actor.isToken ? [token] : linkedTokenDocuments_5_0_4(actor);

    const heldKey = tokens
        .map((linked) => (linked._source.movementAction ?? "").toLowerCase())
        .find((key) => ownedKeys.includes(key));

    return heldKey ?? (ownedKeys.includes("running") ? "running" : ownedKeys[0]);
}

/**
 * Read one movement characteristic node, as the function when 5.0.4 shipped
 *
 * @param {HeroSystem6eActor} actor Actor to read.
 * @param {string} characteristicName Movement characteristic key.
 *
 * @returns {object|undefined} The characteristic node, or undefined when the actor stores no such key.
 */
function getMovementCharacteristic_5_0_4(actor, characteristicName) {
    return actor?.system?.characteristics?.[characteristicName.toLowerCase()];
}

/**
 * List the movement characteristic keys the actor owns, in the order the actor stores them.
 *
 * An actor owns a movement characteristic when its value is greater than zero, so a drained power drops out.
 *
 * @param {HeroSystem6eActor} actor Actor to read.
 *
 * @returns {string[]} Characteristic keys, for example ["running", "flight"].
 */
function ownedMovementKeys_5_0_4(actor) {
    const characteristics = actor?.system?.characteristics;

    if (!characteristics) {
        return [];
    }

    const movementKeys = [...MOVEMENT_POWER_KEYS_6E_5_0_4];

    if (actor.system.is5e) {
        movementKeys.push("gliding");
    }

    return Object.keys(characteristics)
        .filter((key) => movementKeys.includes(key))
        .filter((key) => (parseInt(getMovementCharacteristic_5_0_4(actor, key)?.value) || 0) > 0);
}

/**
 * Actor types with no STR characteristic, as 5.0.4 defined them.
 */
const TYPES_WITHOUT_STR_5_0_4 = Object.freeze(["base2", "computer", "ai"]);

/**
 * ActiveEffect flags the STR penalties carry, as 5.0.4 defined them.
 */
const STR_PENALTY_FLAGS_5_0_4 = Object.freeze(["encumbrance", "str0"]);

/**
 * Delete the encumbrance and STR 0 ActiveEffects from an actor whose type has no STR.
 *
 * A type without STR can carries nothing, so 5.0.4 gives it no penalty. Before that is was the same as a STR of 0.
 *
 * @param {HeroSystem6eActor} actor Actor to clean. An unlinked token actor works the same way.
 */
async function removeStrPenaltiesFromTypesWithoutStr_5_0_4(actor) {
    if (!actor || !TYPES_WITHOUT_STR_5_0_4.includes(actor.type)) {
        return;
    }

    const penaltyIds = actor.effects
        .filter((effect) => STR_PENALTY_FLAGS_5_0_4.some((flag) => effect.flags?.[game.system.id]?.[flag]))
        .map((effect) => effect.id);

    if (penaltyIds.length !== 0) {
        return actor.deleteEmbeddedDocuments("ActiveEffect", penaltyIds, { render: false });
    }
}

/**
 * The Vehicle Size table's size-0 height, in inches. A copy of convertCmToInches(100) from
 * module/utility/units.mjs, frozen at the version that started storing the base.
 */
const VEHICLE_HEIGHT_BASE_INCHES_5_0_7 = 100 / 2.54;

/**
 * Write the vehicle's height base into CHARACTER_INFO.HEIGHT. Earlier versions held no figure there.
 *
 * @param {HeroSystem6eActor} actor Vehicle to write. The queue filter admits vehicles only.
 */
async function storeVehicleHeightBase_5_0_7(actor) {
    if (actor.system.CHARACTER.CHARACTER_INFO.HEIGHT === VEHICLE_HEIGHT_BASE_INCHES_5_0_7) {
        return;
    }

    return actor.update(
        { "system.CHARACTER.CHARACTER_INFO.HEIGHT": VEHICLE_HEIGHT_BASE_INCHES_5_0_7 },
        { render: false },
    );
}

/**
 * Delete stored ActiveEffect rows carrying the size or basesize flag, from every actor type.
 *
 * The derived effects replaced the stored writes, and the allApplicableEffects override skips stored
 * rows, so each row is inert until this deletes it.
 *
 * @param {HeroSystem6eActor} actor Actor to clean. An unlinked token actor works the same way.
 */
async function removeStoredSizeEffects_5_0_7(actor) {
    const sizeIds = actor.effects
        .filter((effect) => effect.flags?.[game.system.id]?.size || effect.flags?.[game.system.id]?.basesize)
        .map((effect) => effect.id);

    if (sizeIds.length !== 0) {
        return actor.deleteEmbeddedDocuments("ActiveEffect", sizeIds, { render: false });
    }
}

/**
 * Delete stored ActiveEffect rows carrying the encumbrance flag, from every actor type.
 *
 * The derived penalty replaced the stored write, and the allApplicableEffects override skips stored
 * rows, so each row is inert until this deletes it. STR 0 rows keep their flag and stay: that
 * penalty is still a persisted write.
 *
 * @param {HeroSystem6eActor} actor Actor to clean. An unlinked token actor works the same way.
 */
async function removeStoredEncumbranceEffects_5_0_7(actor) {
    const encumbranceIds = actor.effects
        .filter((effect) => effect.flags?.[game.system.id]?.encumbrance)
        .map((effect) => effect.id);

    if (encumbranceIds.length !== 0) {
        return actor.deleteEmbeddedDocuments("ActiveEffect", encumbranceIds, { render: false });
    }
}

/**
 * Recursively remove every `dehydratedManeuverItem` flag from a value, descending into arrays,
 * plain objects, and JSON-string-encoded blobs (dehydrated items are stored as JSON strings, and
 * one dehydrated item can nest another inside its effect flags).
 */
function stripDehydratedManeuverItem_4_3_15(messageDataFragment) {
    if (typeof messageDataFragment === "string") {
        // Cheap guard - only pay for JSON.parse when the marker is actually present.
        if (!messageDataFragment.includes("dehydratedManeuverItem")) {
            return messageDataFragment;
        }

        try {
            return JSON.stringify(stripDehydratedManeuverItem_4_3_15(JSON.parse(messageDataFragment)));
        } catch {
            // Not a JSON string (e.g. rendered HTML content), leave it untouched.
            return messageDataFragment;
        }
    }

    if (Array.isArray(messageDataFragment)) {
        return messageDataFragment.map((entry) => stripDehydratedManeuverItem_4_3_15(entry));
    }

    if (messageDataFragment && typeof messageDataFragment === "object") {
        const cleaned = {};
        for (const [key, entry] of Object.entries(messageDataFragment)) {
            if (key === "dehydratedManeuverItem") {
                continue;
            }
            cleaned[key] = stripDehydratedManeuverItem_4_3_15(entry);
        }
        return cleaned;
    }

    return messageDataFragment;
}

async function removeDehydratedManeuverItemFromMessages_4_3_15(messages) {
    const updates = [];
    for (const message of messages) {
        try {
            const originalFlags = message.toObject().flags;

            // Nothing to do unless this message actually carries the bloat.
            if (!JSON.stringify(originalFlags ?? {}).includes("dehydratedManeuverItem")) {
                continue;
            }

            updates.push({ _id: message.id, flags: stripDehydratedManeuverItem_4_3_15(originalFlags) });
        } catch (e) {
            console.error(`Failed to clean dehydratedManeuverItem from chat message ${message?.id}`, e);
        }
    }

    if (updates.length > 0) {
        await ChatMessage.updateDocuments(updates);
    }
}

async function deleteInvalidItems4_2_18(actor) {
    try {
        await deleteItemsWithInvalidTypesFromActor4_2_18(actor);
    } catch (e) {
        console.error(e);
    }
}

// These document types are no longer supported.
// The types starting with underscores have been invalidated in item.migrateData.
const invalidItemTypesToDelete4_2_18 = ["attack", "defense", "movement", "misc"];

async function deleteItemsWithInvalidTypesFromActor4_2_18(actor) {
    const deletingItemPromises = [];

    try {
        for (const itemId of actor.items.invalidDocumentIds) {
            const item = actor.items.getInvalid(itemId);
            if (invalidItemTypesToDelete4_2_18.includes(item.type) || item.type.startsWith("_")) {
                console.warn(
                    `Deleting item ${actor.name}/${item.name} with invalid type ${item.type} found during 4.2.18 migration`,
                );
                deletingItemPromises.push(item.delete());
            } else {
                console.error(
                    `Unexpected item ${actor.name}/${item.name} with invalid type=${item.type} found during 4.2.18 migration`,
                );
            }
        }
    } catch (e) {
        console.error(e);
    }

    return Promise.all(deletingItemPromises);
}

/**
 * There were some issues with the descriptions of BRACE, MULTIPLEATTACK, RAPIDFIRE, SET, and SETANDBRACE
 * @param {*} actor
 */
async function migrateActorManeuvers4_2_18(actor) {
    try {
        await readdHeroSystemManeuvers_4_2_18(actor);
    } catch (e) {
        console.error(e);
    }
}

async function readdHeroSystemManeuvers_4_2_18(actor) {
    // Consider linked and unlinked actors differently.
    if (actor.token) {
        // Don't migrate unlinked token items - we will instead delete them to make them equal to the prototype token's values.
        const maneuversToDelete = actor.token.delta._source.items
            .filter((item) => item.type === "maneuver")
            .filter((i) => !actor.token.baseActor.items.map((i) => i.id).includes(i._id) && !i._tombstone);
        const idsToDelete = maneuversToDelete.map((i) => i._id);
        return actor.deleteEmbeddedDocuments("Item", idsToDelete);
    } else {
        // Delete all existing maneuvers from our linked actors
        const existingManeuverIds = actor.items
            .filter((power) => power.type?.includes("maneuver"))
            .map((item) => item.id);
        await actor.deleteEmbeddedDocuments("Item", existingManeuverIds);

        // Add all maneuvers for this version
        const powerList = actor.is5e ? CONFIG.HERO.powers5e : CONFIG.HERO.powers6e;
        const maneuverList = powerList.filter((power) => power.type?.includes("maneuver"));
        const maneuverItemsData = maneuverList.map((maneuverBaseInfo) =>
            buildManeuverItemData_4_2_18(actor, maneuverBaseInfo),
        );
        return actor.createEmbeddedDocuments("Item", maneuverItemsData);
    }
}

function buildManeuverItemData_4_2_18(actor, maneuver) {
    const name = maneuver.name;
    const XMLID = maneuver.key;

    const maneuverDetails = maneuver.maneuverDesc;
    const ADDSTR = maneuverDetails.addStr;
    const DC = maneuverDetails.dc;
    const DCV = maneuverDetails.dcv;
    const EFFECT = maneuverDetails.effects;
    const OCV = maneuverDetails.ocv;
    const PHASE = maneuverDetails.phase;
    const RANGE = maneuverDetails.range || "0";
    const USEWEAPON = maneuverDetails.useWeapon; // "No" if unarmed or not offensive maneuver
    const WEAPONEFFECT = maneuverDetails.weaponEffect; // Not be present if not offensive maneuver

    const itemData = {
        name,
        type: "maneuver",
        system: {
            active: false, // TODO: This is probably not always true. It should, however, be generated in other means.
            description: EFFECT,
            is5e: actor.is5e,
            ADDSTR,
            DC,
            DCV,
            DISPLAY: name, // Not sure we should allow editing of basic maneuvers
            EFFECT,
            OCV,
            PHASE,
            RANGE,
            USEWEAPON,
            WEAPONEFFECT,
            XMLID,
            // MARTIALARTS consists of a list of MANEUVERS, the MARTIALARTS MANEUVERS have more props than our basic ones.
            // Adding in some of those props as we may enhance/rework the basic maneuvers in the future.
            //  <MANEUVER XMLID="MANEUVER" ID="1705867725258" BASECOST="4.0" LEVELS="0" ALIAS="Block" POSITION="1"
            //  MULTIPLIER="1.0" GRAPHIC="Burst" COLOR="255 255 255" SFX="Default" SHOW_ACTIVE_COST="Yes"
            //  INCLUDE_NOTES_IN_PRINTOUT="Yes" NAME="" CATEGORY="Hand To Hand" DISPLAY="Martial Block" OCV="+2"
            //  DCV="+2" DC="0" PHASE="1/2" EFFECT="Block, Abort" ADDSTR="No" ACTIVECOST="20" DAMAGETYPE="0"
            //  MAXSTR="0" STRMULT="1" USEWEAPON="Yes" WEAPONEFFECT="Block, Abort">
        },
    };

    if (!itemData.name) {
        console.error("Missing name", itemData);
        return;
    }

    return itemData;
}

async function deleteItemsWithInvalidTypesFromSideBar4_2_18(item) {
    try {
        if (invalidItemTypesToDelete4_2_18.includes(item.type) || item.type.startsWith("_")) {
            console.warn(
                `Deleting item ${item.name} with invalid type ${item.type} found during 4.2.18 migration:`,
                item,
            );
            await item.delete();
        } else {
            console.error(`Unexpected item with invalid type=${item.type} found during 4.2.18 migration:`, item);
        }
    } catch (e) {
        console.error(e);
    }
}

async function migrateTo4_2_17(actor) {
    try {
        await fixupPslChoices4_2_17(actor);
    } catch (e) {
        console.error(e);
    }
}

// PSLs, prior to this, did not have links. Add them.
async function fixupPslChoices4_2_17(actor) {
    const itemUpdates = [];

    for (const item of actor.items) {
        if (!item.isPsl) {
            continue;
        }

        const pslUpdates = {};
        let changes = false;

        // Setup targetId
        const allAdders = foundry.utils.deepClone(item.system._source.ADDER);
        for (const customAdder of allAdders.filter((a) => a.XMLID === "ADDER")) {
            const targetId = (item.actor?.pslItems || []).find((item) => {
                // A match has the exact name, ALIAS, or XMLID (ignoring case). The most precise
                // is thus providing a unique name - other options can potentially have multiple matches of which
                // we'll end up with the first. This could result in a situation where someone can not match
                // the attack they actually want.
                // NOTE: We do allow a case insensitve match
                const aliasToMatch = customAdder.ALIAS.toLowerCase();

                return (
                    item.name.toLowerCase() === aliasToMatch ||
                    item.system.ALIAS?.toLowerCase() === aliasToMatch ||
                    item.system.XMLID?.toLowerCase() === aliasToMatch
                );
            })?.id;

            if (!targetId && customAdder.BASECOST === 0 && customAdder.ALIAS) {
                console.warn(`Failed to match custom adder ${customAdder.ALIAS} for PSL ${item.detailedName()}.`);
            }

            if (customAdder.targetId !== targetId) {
                customAdder.targetId = targetId;
                changes = true;
            }
        }
        pslUpdates["system.ADDER"] = allAdders;

        if (changes) {
            pslUpdates._id = item._id;
            itemUpdates.push(pslUpdates);
        }
    }

    return itemUpdates.length > 0
        ? Item.implementation.updateDocuments(itemUpdates, { parent: actor })
        : Promise.resolve(true);
}

async function migrateTo4_3_7(actor) {
    try {
        // Make sure item names have correct item.NAME
        if (!actor.token) {
            const itemChanges = [];
            for (const item of actor.items) {
                // Using preBuildName_4_3_7 instead of item.preBuildName because we want to make sure that any future changes to
                // preBuildName don't cause migration issues.
                const newName = preBuildName_4_3_7(item.system, item);
                if (item.name !== newName) {
                    itemChanges.push({ _id: item._id, name: newName });
                    console.log(newName, item);
                }
            }
            if (itemChanges.length > 0) {
                await actor.updateEmbeddedDocuments("Item", itemChanges);
            }
        }
    } catch (e) {
        console.error(e);
    }
}

async function migrateTo4_3_5(actor) {
    try {
        // We only want to add the untrained skill for prototype actors, not unlinked actors.
        if (!actor.token) {
            const _untrainedSkillItem = actor.items.find((item) => item.system.XMLID === "UNTRAINED");
            if (!_untrainedSkillItem) {
                await actor.addUntrainedSkill();
            }
        }
    } catch (e) {
        console.error(e);
    }
}

async function migrateTo4_2_14(actor) {
    try {
        await fixupCslChoices4_2_14(actor);
    } catch (e) {
        console.error(e);
    }
}

// Many CSLs have invalid choices in their internal structure. Fix them.
// Note that this is very similar to fixupCslChoices_4_2_9 except it has bug fixes that caused the
// 4.2.9 migration to not run properly for some actors/items
async function fixupCslChoices4_2_14(actor) {
    const itemUpdates = [];

    for (const item of actor.items) {
        if (!item.isCsl) {
            continue;
        }

        // We have a bug in isCsl right now that shows all SKILL_LEVELS as CSLs. Work around it for the time being.
        if (item.system.XMLID === "SKILL_LEVELS" && item.system.OPTIONID !== "OVERALL") {
            continue;
        }

        const cslUpdates = {};
        let changes = false;

        // Initialize csl array making sure that the selectedChoice is a valid allowedChoices.
        const allowedChoices = item.cslChoices;
        const selectedChoices = foundry.utils.deepClone(item.system._source.csl || []); // NOTE: Very old items won't even have a csl array
        const expectedNumEntries = Math.max(selectedChoices.length, item.system.LEVELS);
        selectedChoices.length = expectedNumEntries; // Truncate or expand the array as required

        // Make sure none of the selectedChoices are outside the possibleChoices set. If they are,
        // just set them to the first option of the possibleChoices (because who knows what is best).
        for (let i = 0; i < expectedNumEntries; ++i) {
            if (allowedChoices[selectedChoices[i]] === undefined) {
                selectedChoices[i] = Object.keys(allowedChoices)[0];
                changes = true;
            }
        }
        cslUpdates["system.csl"] = selectedChoices;

        // Setup targetId
        const allAdders = foundry.utils.deepClone(item.system._source.ADDER);
        for (const customAdder of allAdders.filter((a) => a.XMLID === "ADDER")) {
            const targetId = (item.actor?.cslItems || []).find((item) => {
                // A match has the exact name, ALIAS, or XMLID (ignoring case). The most precise
                // is thus providing a unique name - other options can potentially have multiple matches of which
                // we'll end up with the first. This could result in a situation where someone can not match
                // the attack they actually want.
                // NOTE: We do allow a case insensitve match
                const aliasToMatch = customAdder.ALIAS.toLowerCase();

                return (
                    item.name.toLowerCase() === aliasToMatch ||
                    item.system.ALIAS?.toLowerCase() === aliasToMatch ||
                    item.system.XMLID?.toLowerCase() === aliasToMatch
                );
            })?.id;

            if (!targetId && customAdder.BASECOST === 0 && customAdder.ALIAS) {
                console.warn(`Failed to match custom adder ${customAdder.ALIAS} for CSL ${item.detailedName()}.`);
            }

            if (customAdder.targetId !== targetId) {
                customAdder.targetId = targetId;
                changes = true;
            }
        }
        cslUpdates["system.ADDER"] = allAdders;

        if (changes) {
            cslUpdates._id = item._id;
            itemUpdates.push(cslUpdates);
        }
    }

    return itemUpdates.length > 0
        ? Item.implementation.updateDocuments(itemUpdates, { parent: actor })
        : Promise.resolve(true);
}

async function migrateTo4_2_12(actor) {
    try {
        await refreshWeaponMaster(actor);
    } catch (e) {
        console.error(e);
    }
}

async function refreshWeaponMaster(actor) {
    // Weapon Master acts like a CSL and is now supported. Need the csl prop array built.
    try {
        const weaponMasterItems = actor.items.filter((item) => item.system.XMLID === "WEAPON_MASTER");

        for (const item of weaponMasterItems) {
            try {
                const numEntries = 6 * item.system.LEVELS;
                const csl = Array.from({ length: numEntries }, () => "dc");
                await item.update({ [`system.csl`]: csl });
            } catch (e) {
                console.error(e, item);
            }
        }
    } catch (e) {
        console.error(e, actor);
    }
}

async function migrateTo4_2_9(actor) {
    try {
        await fixupCslChoices4_2_9(actor);
    } catch (e) {
        console.error(e);
    }
}

// Many CSLs have invalid choices in their internal structure. Fix them.
async function fixupCslChoices4_2_9(actor) {
    const itemUpdates = [];

    for (const item of actor.items) {
        if (!item.isCsl) {
            continue;
        }

        // We have a bug in isCsl right now that shows all SKILL_LEVELS as CSLs. Work around it for the time being.
        if (item.system.XMLID === "SKILL_LEVELS" && item.system.OPTIONID !== "OVERALL") {
            continue;
        }

        const cslUpdates = {};
        let changes = false;

        // Initialize csl array making sure that the selectedChoice is a valid allowedChoices.
        const allowedChoices = item.cslChoices;
        const selectedChoices = foundry.utils.deepClone(item.system._source.csl);
        const expectedNumEntries = Math.max(selectedChoices.length, item.system.LEVELS);
        selectedChoices.length = expectedNumEntries; // Truncate or expand the array as required

        // Make sure none of the selectedChoices are outside the possibleChoices set. If they are,
        // just set them to the first option of the possibleChoices (because who knows what is best).
        for (let i = 0; i < expectedNumEntries; ++i) {
            if (allowedChoices[selectedChoices[i]] === undefined) {
                selectedChoices[i] = Object.keys(allowedChoices)[0];
                changes = true;
            }
        }
        cslUpdates["system.csl"] = selectedChoices;

        // Setup targetId
        const allAdders = foundry.utils.deepClone(item.system._source.ADDER);
        for (const customAdder of allAdders.filter((a) => a.XMLID === "ADDER")) {
            const targetId = (item.actor?.cslItems || []).find((item) => {
                // A match has the exact name, ALIAS, or XMLID (ignoring case). The most precise
                // is thus providing a unique name - other options can potentially have multiple matches of which
                // we'll end up with the first. This could result in a situation where someone can not match
                // the attack they actually want.
                const aliasToMatch = `^${customAdder.ALIAS}$`;

                return (
                    `${item.name}`.match(new RegExp(aliasToMatch, "i")) ||
                    `${item.system.ALIAS}`.match(new RegExp(aliasToMatch, "i")) ||
                    `${item.system.XMLID}`.match(new RegExp(aliasToMatch, "i"))
                );
            })?.id;

            if (!targetId && customAdder.BASECOST === 0 && customAdder.ALIAS) {
                console.warn(`Failed to match custom adder ${customAdder.ALIAS} for CSL ${item.detailedName()}.`);
            }

            if (customAdder.targetId !== targetId) {
                customAdder.targetId = targetId;
                changes = true;
            }
        }
        cslUpdates["system.ADDER"] = allAdders;

        if (changes) {
            cslUpdates._id = item._id;
            itemUpdates.push(cslUpdates);
        }
    }

    return itemUpdates.length > 0
        ? Item.implementation.updateDocuments(itemUpdates, { parent: actor })
        : Promise.resolve(true);
}

async function migrateTo4_2_5(actor) {
    try {
        await replaceFreeStuffWithProperEdition(actor);
        await refreshSkillLevelsOverall(actor);
    } catch (e) {
        console.error(e);
    }
}

async function migrateTo4_2_0(actor) {
    try {
        await addPerceptionXmlTag(actor);
        await coerceIs5eToBoolean(actor);
        await addXmlidToCharacteristics(actor);
        //await convertCharacteristicsToItem(actor);
    } catch (e) {
        console.error(e);
    }
}

async function replaceFreeStuffWithProperEdition(actor) {
    // Check for any 5e/6e mismatched free items
    const mismatchItem = actor.items.find(
        (item) =>
            (item.system.XMLID === "PERCEPTION" || item.type === "maneuver") &&
            (item.system.is5e !== actor.system.is5e || !item.baseInfo),
    );

    if (mismatchItem) {
        // Add perception and maneuvers (also removes all mismatched free items)
        await actor.addFreeStuff();
    }
}

async function refreshSkillLevelsOverall(actor) {
    // SKILL_LEVELS (4.2.5) has an OVERALL that acts like a CSL.  Need the csl prop array built.
    try {
        const overallSkillLevelItems = actor.items.filter(
            (item) => item.system.XMLID === "SKILL_LEVELS" && item.system.OPTIONID === "OVERALL",
        );

        for (const item of overallSkillLevelItems) {
            try {
                const LEVELS = item.system.LEVELS;
                if (item.system.csl.length !== LEVELS) {
                    const defaultChoice = Object.keys(item.cslChoices)[0];
                    const csl = Array.from({ length: LEVELS }, (_, idx) => item.system.csl?.[idx] || defaultChoice);
                    await item.update({ [`system.csl`]: csl });
                }
            } catch (e) {
                console.error(e, item);
            }
        }
    } catch (e) {
        console.error(e, actor);
    }
}

async function addXmlidToCharacteristics(actor) {
    const changes = {};
    for (const key of Object.keys(actor.system).filter((o) => o.match(/[A-Z]/))) {
        const char = actor.system[key];
        if (char instanceof HeroItemCharacteristic && !char.XMLID) {
            changes[`system.${key}.XMLID`] = key;
            changes[`system.${key}.xmlTag`] = key;
        }
    }
    if (Object.keys(changes).length > 0) {
        await actor.update(changes);
    }
}

async function addPerceptionXmlTag(actor) {
    const perception = actor.items.find((i) => i.system.XMLID === "PERCEPTION" && i.system.xmlTag !== "SKILL");
    if (perception) {
        await perception.update({ "system.xmlTag": "SKILL" });
    }
    return;
}

// https://github.com/dmdorman/hero6e-foundryvtt/issues/2812
async function coerceIs5eToBoolean(actor) {
    if (!actor.system.is5e && actor.system.is5e !== false) {
        await actor.update({ "system.is5e": false });
    }

    const itemUpdates = [];
    for (const item of actor.items.filter((i) => !i.system.is5e && i.system.is5e !== false)) {
        if (!item.baseInfo) {
            if (["maneuver", "attack"].includes(item.type)) {
                console.error(
                    `${actor.name}/${item.detailedName()} deleting invalid ${actor.system.is5e ? "5e" : "6e"} ${item.type}`,
                );
                await item.delete();
                continue;
            }
            console.error(`${actor.name}/${item.detailedName()} has no baseInfo`);
        }
        itemUpdates.push({ _id: item.id, "system.is5e": actor.system.is5e });
    }

    if (itemUpdates.length > 0) {
        await actor.updateEmbeddedDocuments("Item", itemUpdates);
    }
}

// We no longer need __InternalManeuverPlaceholderWeapon as we now have effective attack items. Delete
// it from all actors.
async function removePlaceholderWeaponItem(actor) {
    try {
        const itemIdsToDelete = actor.items
            .filter((item) => item.name === "__InternalManeuverPlaceholderWeapon")
            .map((item) => item.id);
        await actor.deleteEmbeddedDocuments("Item", itemIdsToDelete);
    } catch (e) {
        console.error(e);
    }
}

// V13 requires scopes on all flags. Scoped flags work just fine in V12.
// While not absolutely necessasry, we will move all unscoped flags
// into the game.system.id scope so any ongoing effects/statuses/movementState/etc don't get lost.
async function flagScopes(actor) {
    try {
        if (!actor) return false;

        // Leave flags owned by core, the world, or an installed module alone; only
        // unscoped keys move into the system scope.
        const validScopes = new Set(["core", "world", game.system.id, ...game.modules.keys()]);

        const actorUpdates = {};
        for (const prop of Object.keys(actor.flags).filter((f) => !validScopes.has(f))) {
            actorUpdates[`flags.${prop}`] = new foundry.data.operators.ForcedDeletion();
            actorUpdates[`flags.${game.system.id}.${prop}`] = actor.flags[prop];
        }
        if (Object.keys(actorUpdates).length > 0) {
            await actor.update(actorUpdates);
        }

        const itemUpdates = [];
        for (const item of actor.items.filter((i) => Object.keys(i.flags).length > 0)) {
            const update = { _id: item.id };
            for (const prop of Object.keys(item.flags).filter((f) => !validScopes.has(f))) {
                update[`flags.${prop}`] = new foundry.data.operators.ForcedDeletion();
                update[`flags.${game.system.id}.${prop}`] = item.flags[prop];
            }
            if (Object.keys(update).length > 1) {
                itemUpdates.push(update);
            }
        }
        if (itemUpdates.length > 0) {
            await actor.updateEmbeddedDocuments("Item", itemUpdates);
        }

        const effectUpdates = [];
        for (const effect of actor.effects.filter((i) => Object.keys(i.flags).length > 0)) {
            const update = { _id: effect.id };
            for (const prop of Object.keys(effect.flags).filter((f) => !validScopes.has(f))) {
                update[`flags.${prop}`] = new foundry.data.operators.ForcedDeletion();
                update[`flags.${game.system.id}.${prop}`] = effect.flags[prop];
            }
            if (Object.keys(update).length > 1) {
                effectUpdates.push(update);
            }
        }
        if (effectUpdates.length > 0) {
            await actor.updateEmbeddedDocuments("ActiveEffect", effectUpdates);
        }

        // NOTE: we are not upgrading combat & combatants (see warning in 4.1.0 changelog)
    } catch (e) {
        console.error(e);
    }
}

async function removeStrengthPlaceholderAndCreateActivePropertyAndRemoveHeroicProperty(actor) {
    try {
        if (!actor) return false;

        // Remove the isHeroic property as it is now calculated on the fly
        await actor.update({ "system.isHeroic": new foundry.data.operators.ForcedDeletion() });

        // Delete strength placeholder as we need many of them so will be creating them on the fly.
        const itemIdsToDelete = actor.items
            .filter((item) => item.name === "__InternalStrengthPlaceholder")
            .map((item) => item.id);
        await actor.deleteEmbeddedDocuments("Item", itemIdsToDelete);

        // Create the _active object for all items
        const updates = actor.items
            .map((item) => {
                if (!item.system._active) {
                    return { _id: item._id, "system._active": {} };
                }

                return undefined;
            })
            .filter(Boolean);

        await actor.updateEmbeddedDocuments("Item", updates);
    } catch (e) {
        const msg = `Migration of actors to 4.0.26 failed for ${actor?.name}. Please report.`;
        console.error(msg, e);
        if (game.user.isGM && game.settings.get(game.system.id, "alphaTesting")) {
            await ui.notifications.warn(msg);
        }
    }
}

async function replaceActorsBuiltInManeuvers(actor) {
    try {
        if (!actor) return false;

        const timer = {};

        // Remove all built in maneuvers
        timer.deleteStart = Date.now();
        await actor.deleteEmbeddedDocuments(
            "Item",
            actor.items.filter((power) => power.type?.includes("maneuver")).map((o) => o.id),
        );
        timer.deleteEnd = Date.now();

        if (actor.type !== "pc" && actor.type !== "npc") {
            return;
        }

        // Add in all built in maneuvers
        timer.maneuversStart = Date.now();
        await actor.addHeroSystemManeuvers();
        timer.maneuversEnd = Date.now();
    } catch (e) {
        const msg = `Migration of maneuvers to 4.0.14 failed for ${actor?.name}. Please report.`;
        console.error(msg, e);
        if (game.user.isGM && game.settings.get(game.system.id, "alphaTesting")) {
            await ui.notifications.warn(msg);
        }
    }
}

/**
 * Automatons had maneuvers stripped out in 4.0.14's migration. Add them back in.
 * @param {*} actor
 * @returns
 */
async function addManeuversForAutomaton(actor) {
    try {
        if (!actor) return false;

        // Delete perception if it has it so that we can start with a blank slate.
        await actor.items.find((item) => item.system.XMLID === "PERCEPTION")?.delete();

        // Add perception and maneuvers
        await actor.addFreeStuff();
    } catch (e) {
        const msg = `Adding freebees to Automaton in 4.0.15 failed for ${actor?.name}. Please report.`;
        console.error(msg, e);
        if (game.user.isGM && game.settings.get(game.system.id, "alphaTesting")) {
            await ui.notifications.warn(msg);
        }
    }
}

/**
 * 5e Automatons, NPCs, and PCs were missing the OTHERATTACKS maneuver accidentally.
 * @param {*} actor
 * @returns
 */
async function addOtherAttacksManeuversForAutomatonPcNpc(actor) {
    try {
        if (!actor) return false;

        // If doesn't already have this maneuver
        const alreadyHasOtherAttacksManeuver = actor.items.find((item) => item.system.XMLID === "OTHERATTACKS");
        if (alreadyHasOtherAttacksManeuver) {
            return false;
        }

        // Add the maneuver
        const otherAttacksManeuver = CONFIG.HERO.powers5e.find((power) => power.key === "OTHERATTACKS");
        await actor.addManeuver(otherAttacksManeuver);
    } catch (e) {
        const msg = `Adding OTHERATTACKS in 4.0.16 failed for ${actor?.name}. Please report.`;
        console.error(msg, e);
        if (game.user.isGM && game.settings.get(game.system.id, "alphaTesting")) {
            await ui.notifications.warn(msg);
        }
    }
}

function preBuildName_4_3_7(changesSystem, item) {
    // Used to update item.name with NAME/ALIAS/XMLID
    const _NAME = changesSystem?.NAME ?? item.system.NAME;
    const _DISPLAY = changesSystem?.DISPLAY ?? item.system.DISPLAY; // For Combat Maneuvers
    const _ALIAS = changesSystem?.ALIAS ?? item.system.ALIAS;
    const _XMLID = changesSystem?.XMLID ?? item.system.XMLID;
    const _INPUT = changesSystem?.INPUT ?? item.system.INPUT;
    const _TYPE = changesSystem?.TYPE ?? item.system.TYPE;
    const _ADDER = changesSystem?.ADDER ?? item.system.ADDER ?? [];

    let newName;

    // Custom name
    switch (item.system.XMLID) {
        case "ABSORPTION":
        case "AID":
        case "DISPEL":
        case "DRAIN":
        case "SUCCOR":
        case "SUPPRESS":
        case "HEALING":
            {
                newName = _NAME || `${_ALIAS} ${_INPUT}`;
            }
            break;

        case "ACCIDENTALCHANGE":
        case "ANALYZE":
        case "PROFESSIONAL_SKILL":
        case "KNOWLEDGE_SKILL":
        case "SCIENCE_SKILL":
        case "DEPENDENCE":
        case "DEPENDENTNPC":
        case "DISTINCTIVEFEATURES":
        case "ENRAGED":
        case "FAST_DRAW":
        case "HUNTED":
        case "LANGUAGE":
        case "POWERSKILL":
        case "PSYCHOLOGICALLIMITATION":
        case "PHYSICALLIMITATION":
        case "REPUTATION":
        case "RIVALRY":
        case "SOCIALLIMITATION":
        case "SUSCEPTIBILITY":
        case "VULNERABILITY":
            {
                // RIVALRY uses DESCRIPTION adder
                const details = (
                    _INPUT ||
                    _TYPE ||
                    _ADDER
                        .find((a) => a.XMLID === "DESCRIPTION")
                        ?.OPTION_ALIAS.replace(/^.*?\(/, "")
                        .replace(/\).*$/, "")
                )?.trim();
                if (details) {
                    newName = _NAME || `${_ALIAS}: ${details}`;
                } else {
                    newName = _NAME || `${_ALIAS}`;
                }
            }
            break;

        default:
            newName = _NAME || _ALIAS || _DISPLAY || _XMLID;
            break;
    }

    return newName || `${item.type} ${item.id}`; // Fallback to something identifiable if no name can be built
}
