// ST-Grouping - 提示词分组核心逻辑
// 原始来源: prompt-entry-grouping/lib/entry-grouping.js
// 分组数据存储在预设的 extensions.entryGrouping 字段中

import { getCurrentApiInfo, generateUUID } from './utils.js';

const DEFAULT_GROUP_NAME = '分组';
const DEFAULT_MODE = 'inclusive';

/**
 * 创建分组 ID
 * @returns {string} - 唯一ID
 */
function createGroupId() {
    try {
        if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    } catch { }
    return `peg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 转换为数组
 * @param {*} value - 值
 * @returns {Array} - 数组
 */
function asArray(value) {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
}

/**
 * 检查是否为普通对象
 * @param {*} value - 值
 * @returns {boolean}
 */
function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 读取分组名称
 * @param {Object} entry - 分组条目
 * @returns {string} - 分组名称
 */
function readGroupName(entry) {
    return entry?.name || entry?.groupName || DEFAULT_GROUP_NAME;
}

/**
 * 检查是否为标识符锚点分组
 * @param {Object} entry - 条目
 * @returns {boolean}
 */
function isIdentifierAnchorGrouping(entry) {
    return typeof entry?.startIdentifier === 'string' || typeof entry?.endIdentifier === 'string';
}

/**
 * 读取旧版索引分组的起止索引
 * @param {Object} entry - 条目
 * @returns {{startIndex: number, endIndex: number}|null} - 不是旧版索引分组时返回 null
 */
function readLegacyIndexes(entry) {
    if (typeof entry?.startIndex === 'number' && typeof entry?.endIndex === 'number') {
        return { startIndex: entry.startIndex, endIndex: entry.endIndex };
    }

    // 早期版本在锚点解析不了时会把旧格式改写成 legacyStartIndex/legacyEndIndex，
    // 之后再也读不出来；这里一并识别，把这些分组找回来
    if (!isIdentifierAnchorGrouping(entry)
        && typeof entry?.legacyStartIndex === 'number'
        && typeof entry?.legacyEndIndex === 'number') {
        return { startIndex: entry.legacyStartIndex, endIndex: entry.legacyEndIndex };
    }

    return null;
}

/**
 * 规范化分组条目（用于读取）
 * @param {Object} entry - 原始条目
 * @param {Array} orderedIdentifiers - 有序标识符列表
 * @returns {Object|null} - 规范化后的条目
 */
function normalizeForRead(entry, orderedIdentifiers) {
    if (!isPlainObject(entry)) return null;

    const legacyIndexes = readLegacyIndexes(entry);
    if (legacyIndexes) {
        const startIdentifier = Array.isArray(orderedIdentifiers) ? orderedIdentifiers[legacyIndexes.startIndex] : null;
        const endIdentifier = Array.isArray(orderedIdentifiers) ? orderedIdentifiers[legacyIndexes.endIndex] : null;
        if (typeof startIdentifier === 'string' && typeof endIdentifier === 'string') {
            return {
                id: typeof entry.id === 'string' ? entry.id : createGroupId(),
                name: readGroupName(entry),
                startIdentifier,
                endIdentifier,
                mode: entry.mode || DEFAULT_MODE,
            };
        }

        return {
            id: typeof entry.id === 'string' ? entry.id : createGroupId(),
            name: readGroupName(entry),
            mode: entry.mode || DEFAULT_MODE,
            unresolved: true,
            legacyStartIndex: legacyIndexes.startIndex,
            legacyEndIndex: legacyIndexes.endIndex,
        };
    }

    if (isIdentifierAnchorGrouping(entry)) {
        const startIdentifier = typeof entry.startIdentifier === 'string' ? entry.startIdentifier : null;
        const endIdentifier = typeof entry.endIdentifier === 'string' ? entry.endIdentifier : null;
        if (startIdentifier && endIdentifier) {
            return {
                id: typeof entry.id === 'string' ? entry.id : createGroupId(),
                name: readGroupName(entry),
                startIdentifier,
                endIdentifier,
                mode: entry.mode || DEFAULT_MODE,
            };
        }

        return {
            id: typeof entry.id === 'string' ? entry.id : createGroupId(),
            name: readGroupName(entry),
            mode: entry.mode || DEFAULT_MODE,
            unresolved: true,
            legacyStartIndex: entry.legacyStartIndex,
            legacyEndIndex: entry.legacyEndIndex,
        };
    }

    return null;
}

/**
 * 规范化分组条目（用于写入）
 * @param {Object} entry - 原始条目
 * @param {Array} orderedIdentifiers - 有序标识符列表
 * @returns {Object|null} - 规范化后的条目
 */
function normalizeForWrite(entry, orderedIdentifiers) {
    if (!isPlainObject(entry)) return null;

    if (isIdentifierAnchorGrouping(entry)) {
        const normalized = {
            id: typeof entry.id === 'string' ? entry.id : createGroupId(),
            name: readGroupName(entry),
            mode: entry.mode || DEFAULT_MODE,
        };

        if (typeof entry.startIdentifier === 'string') normalized.startIdentifier = entry.startIdentifier;
        if (typeof entry.endIdentifier === 'string') normalized.endIdentifier = entry.endIdentifier;

        if (entry.unresolved) normalized.unresolved = true;
        if (typeof entry.legacyStartIndex === 'number') normalized.legacyStartIndex = entry.legacyStartIndex;
        if (typeof entry.legacyEndIndex === 'number') normalized.legacyEndIndex = entry.legacyEndIndex;

        return normalized;
    }

    const legacyIndexes = readLegacyIndexes(entry);
    if (legacyIndexes) {
        const startIdentifier = Array.isArray(orderedIdentifiers) ? orderedIdentifiers[legacyIndexes.startIndex] : null;
        const endIdentifier = Array.isArray(orderedIdentifiers) ? orderedIdentifiers[legacyIndexes.endIndex] : null;

        if (typeof startIdentifier === 'string' && typeof endIdentifier === 'string') {
            return {
                id: typeof entry.id === 'string' ? entry.id : createGroupId(),
                name: readGroupName(entry),
                startIdentifier,
                endIdentifier,
                mode: entry.mode || DEFAULT_MODE,
            };
        }

        // 列表暂时不完整、锚点解析不了：原样保留旧格式，等能解析时再迁移
        return {
            id: typeof entry.id === 'string' ? entry.id : createGroupId(),
            name: readGroupName(entry),
            mode: entry.mode || DEFAULT_MODE,
            startIndex: legacyIndexes.startIndex,
            endIndex: legacyIndexes.endIndex,
        };
    }

    return null;
}

/**
 * 获取可写入的分组列表
 * @param {Array} rawGroupings - 原始分组
 * @param {Array} orderedIdentifiers - 有序标识符
 * @returns {Array} - 规范化后的分组列表
 */
function getWritableGroupings(rawGroupings, orderedIdentifiers) {
    return asArray(rawGroupings)
        .map((entry) => normalizeForWrite(entry, orderedIdentifiers))
        .filter(Boolean);
}

/**
 * 同步分组到当前活动设置
 * @param {Object} apiInfo - API 信息
 * @param {string} presetName - 预设名称
 * @param {Array} groupings - 分组列表
 */
function syncEntryGroupingToActiveSettings(apiInfo, presetName, groupings) {
    try {
        const presetManager = apiInfo?.presetManager;
        if (!presetManager) return;

        const selectedPresetName = presetManager.getSelectedPresetName?.();
        if (!selectedPresetName || selectedPresetName !== presetName) return;

        const settings = presetManager.getPresetList?.()?.settings;
        if (!isPlainObject(settings)) return;

        if (!isPlainObject(settings.extensions)) settings.extensions = {};
        settings.extensions.entryGrouping = groupings;
    } catch (error) {
        console.warn('[ST-Grouping] 同步当前预设分组扩展数据失败:', error);
    }
}

/**
 * 保存分组：先在预设副本上保存，成功后才同步内存和当前活动设置。
 * 保存失败时直接抛出，内存里的原分组保持不变。
 * @param {Object} apiInfo - API 信息
 * @param {string} presetName - 预设名称
 * @param {Object} presetObj - 内存中的预设对象
 * @param {Array} groupings - 新的分组列表
 */
async function commitPresetGroupings(apiInfo, presetName, presetObj, groupings) {
    const currentExtensions = isPlainObject(presetObj.extensions) ? presetObj.extensions : {};
    const nextPreset = {
        ...presetObj,
        extensions: { ...currentExtensions, entryGrouping: groupings },
    };

    await apiInfo.presetManager.savePreset(presetName, nextPreset, { skipUpdate: true });

    if (!isPlainObject(presetObj.extensions)) presetObj.extensions = {};
    presetObj.extensions.entryGrouping = groupings;
    syncEntryGroupingToActiveSettings(apiInfo, presetName, groupings);
}

/**
 * 获取当前加载的预设名称
 * @returns {string|null} - 预设名称
 */
export function getLoadedPresetName() {
    try {
        const apiInfo = getCurrentApiInfo();
        if (!apiInfo?.presetManager) return null;
        return apiInfo.presetManager.getSelectedPresetName?.() || null;
    } catch {
        return null;
    }
}

/**
 * 获取预设对象
 * @param {string} presetName - 预设名称
 * @returns {Object|null} - 预设对象
 */
export function getPreset(presetName) {
    try {
        const apiInfo = getCurrentApiInfo();
        if (!apiInfo?.presetManager) return null;
        return apiInfo.presetManager.getCompletionPresetByName(presetName) || null;
    } catch {
        return null;
    }
}

/**
 * 获取预设的所有分组配置
 * @param {string} presetName - 预设名称
 * @param {Array} orderedIdentifiers - 有序标识符列表
 * @returns {Array} - 分组配置列表
 */
export function getAllPresetGroupings(presetName, orderedIdentifiers) {
    try {
        const preset = getPreset(presetName);
        if (!preset || !preset.extensions) return [];

        const grouping = preset.extensions.entryGrouping;
        if (!grouping) return [];

        return asArray(grouping)
            .map((entry) => normalizeForRead(entry, orderedIdentifiers))
            .filter(Boolean);
    } catch (error) {
        console.warn(`[ST-Grouping] 获取预设 "${presetName}" 的分组配置失败`, error);
        return [];
    }
}

/**
 * 添加新分组
 * @param {string} presetName - 预设名称
 * @param {string} startIdentifier - 开始条目标识符
 * @param {string} endIdentifier - 结束条目标识符
 * @param {string} groupName - 分组名称
 * @param {Array} orderedIdentifiers - 有序标识符列表
 * @returns {Promise<boolean>} - 是否成功
 */
export async function addPresetGrouping(presetName, startIdentifier, endIdentifier, groupName, orderedIdentifiers) {
    try {
        if (typeof startIdentifier !== 'string' || typeof endIdentifier !== 'string') {
            throw new Error('Invalid identifier anchors');
        }

        const apiInfo = getCurrentApiInfo();
        if (apiInfo && apiInfo.presetManager) {
            const presetObj = apiInfo.presetManager.getCompletionPresetByName(presetName);
            if (!presetObj) throw new Error(`Preset "${presetName}" not found`);

            const groupings = getWritableGroupings(presetObj.extensions?.entryGrouping, orderedIdentifiers);
            groupings.push({
                id: createGroupId(),
                name: groupName || DEFAULT_GROUP_NAME,
                startIdentifier,
                endIdentifier,
                mode: DEFAULT_MODE,
            });

            await commitPresetGroupings(apiInfo, presetName, presetObj, groupings);
            return true;
        }

        return false;
    } catch (error) {
        console.error('[ST-Grouping] 添加分组配置失败:', error);
        return false;
    }
}

/**
 * 更新指定分组
 * @param {string} presetName - 预设名称
 * @param {number} groupIndex - 分组索引
 * @param {string} startIdentifier - 开始标识符
 * @param {string} endIdentifier - 结束标识符
 * @param {string} groupName - 分组名称
 * @param {Array} orderedIdentifiers - 有序标识符列表
 * @returns {Promise<boolean>} - 是否成功
 */
export async function updatePresetGrouping(presetName, groupIndex, startIdentifier, endIdentifier, groupName, orderedIdentifiers) {
    try {
        const apiInfo = getCurrentApiInfo();
        if (apiInfo && apiInfo.presetManager) {
            const presetObj = apiInfo.presetManager.getCompletionPresetByName(presetName);
            if (!presetObj) throw new Error(`Preset "${presetName}" not found`);

            const groupings = getWritableGroupings(presetObj.extensions?.entryGrouping, orderedIdentifiers);
            if (groupIndex < 0 || groupIndex >= groupings.length) {
                throw new Error(`Invalid group index: ${groupIndex}`);
            }

            const existing = groupings[groupIndex] || {};
            groupings[groupIndex] = {
                id: existing.id || createGroupId(),
                name: groupName || existing.name || DEFAULT_GROUP_NAME,
                startIdentifier: typeof startIdentifier === 'string' ? startIdentifier : existing.startIdentifier,
                endIdentifier: typeof endIdentifier === 'string' ? endIdentifier : existing.endIdentifier,
                mode: existing.mode || DEFAULT_MODE,
            };

            await commitPresetGroupings(apiInfo, presetName, presetObj, groupings);
            return true;
        }

        return false;
    } catch (error) {
        console.error('[ST-Grouping] 更新分组配置失败:', error);
        return false;
    }
}

/**
 * 删除指定分组
 * @param {string} presetName - 预设名称
 * @param {number} groupIndex - 分组索引
 * @param {Array} orderedIdentifiers - 有序标识符列表
 * @returns {Promise<boolean>} - 是否成功
 */
export async function removePresetGrouping(presetName, groupIndex, orderedIdentifiers) {
    try {
        const apiInfo = getCurrentApiInfo();
        if (apiInfo && apiInfo.presetManager) {
            const presetObj = apiInfo.presetManager.getCompletionPresetByName(presetName);
            if (!presetObj) throw new Error(`Preset "${presetName}" not found`);

            const groupings = getWritableGroupings(presetObj.extensions?.entryGrouping, orderedIdentifiers);
            if (groupIndex < 0 || groupIndex >= groupings.length) {
                throw new Error(`Invalid group index: ${groupIndex}`);
            }

            groupings.splice(groupIndex, 1);

            await commitPresetGroupings(apiInfo, presetName, presetObj, groupings);
            return true;
        }

        return false;
    } catch (error) {
        console.error('[ST-Grouping] 删除分组配置失败:', error);
        return false;
    }
}
