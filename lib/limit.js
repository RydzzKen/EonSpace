/**
 * Limit Manager
 * - Per-user per-tool limits
 * - Global per-tool limits
 * - Global all tools limit
 * - Owner always unlimited unless explicitly set
 */

global.limitData = global.limitData || {
    // userId -> { toolName: limitNumber | -1 (unlimited) }
    users: new Map(),
    // toolName -> limitNumber
    global: new Map(),
    // single number for all tools
    globalAll: null,
    // pending confirmation for /setlimit 0
    pendingReset: new Map() // userId -> timestamp
};

const OWNER_ID = process.env.OWNER_ID ? Number(process.env.OWNER_ID) : 0; // set via env or change here

export function isOwner(userId) {
    return Number(userId) === OWNER_ID;
}

export function setOwnerId(id) {
    // allow runtime override if needed
    process.env.OWNER_ID = String(id);
}

/**
 * Get effective limit for a user + tool
 * Priority:
 * 1. User specific for that tool
 * 2. Global for that tool
 * 3. Global All
 * 4. Unlimited (-1)
 */
export function getLimit(userId, toolName) {
    const uid = Number(userId);
    const tool = String(toolName).toLowerCase();

    // Owner is unlimited by default
    if (isOwner(uid)) return -1;

    const userLimits = global.limitData.users.get(uid);
    if (userLimits && userLimits[tool] !== undefined) {
        return userLimits[tool];
    }

    if (global.limitData.global.has(tool)) {
        return global.limitData.global.get(tool);
    }

    if (global.limitData.globalAll !== null) {
        return global.limitData.globalAll;
    }

    return -1; // unlimited by default
}

/**
 * Check if user can use the tool (simple remaining uses)
 * We store remaining in a separate usage map for simplicity
 */
global.usageData = global.usageData || new Map(); // key: `${userId}:${tool}` -> remaining

export function canUse(userId, toolName) {
    const limit = getLimit(userId, toolName);
    if (limit === -1) return true;

    const key = `${userId}:${toolName}`;
    let remaining = global.usageData.get(key);

    if (remaining === undefined) {
        remaining = limit;
        global.usageData.set(key, remaining);
    }

    return remaining > 0;
}

export function consume(userId, toolName) {
    const limit = getLimit(userId, toolName);
    if (limit === -1) return;

    const key = `${userId}:${toolName}`;
    let remaining = global.usageData.get(key);

    if (remaining === undefined) {
        remaining = limit;
    }

    remaining = Math.max(0, remaining - 1);
    global.usageData.set(key, remaining);
}

export function setUserLimit(userId, toolName, range) {
    const uid = Number(userId);
    const tool = String(toolName).toLowerCase();
    const val = range === 'unlimited' || range === -1 ? -1 : Number(range);

    if (!global.limitData.users.has(uid)) {
        global.limitData.users.set(uid, {});
    }
    global.limitData.users.get(uid)[tool] = val;

    // reset usage
    global.usageData.delete(`${uid}:${tool}`);
}

export function setGlobalLimit(toolName, range) {
    const tool = String(toolName).toLowerCase();
    const val = range === 'unlimited' || range === -1 ? -1 : Number(range);
    global.limitData.global.set(tool, val);

    // clear all usage for this tool
    for (const key of global.usageData.keys()) {
        if (key.endsWith(`:${tool}`)) {
            global.usageData.delete(key);
        }
    }
}

export function setGlobalAll(range) {
    const val = range === 'unlimited' || range === -1 ? -1 : Number(range);
    global.limitData.globalAll = val;

    // clear all usage
    global.usageData.clear();
}

export function clearAllLimits() {
    global.limitData.users.clear();
    global.limitData.global.clear();
    global.limitData.globalAll = null;
    global.usageData.clear();
    global.limitData.pendingReset.clear();
}

export function getStatusText() {
    const lines = [];
    lines.push(`🌍 Global All: ${global.limitData.globalAll === null ? 'Tidak ada' : global.limitData.globalAll}`);
    if (global.limitData.global.size) {
        lines.push('📦 Global per tool:');
        for (const [t, v] of global.limitData.global) {
            lines.push(`  • ${t}: ${v === -1 ? 'Unlimited' : v}`);
        }
    }
    if (global.limitData.users.size) {
        lines.push('👤 User limits:');
        for (const [uid, tools] of global.limitData.users) {
            lines.push(`  • ${uid}:`);
            for (const [t, v] of Object.entries(tools)) {
                lines.push(`      - ${t}: ${v === -1 ? 'Unlimited' : v}`);
            }
        }
    }
    return lines.join('\n') || 'Belum ada limit yang diset.';
}
