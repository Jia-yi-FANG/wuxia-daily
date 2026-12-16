// 《武侠的日常》存档适配层：IndexedDB 主存档 + localStorage 镜像/回退。
//
// 设计：
//   - 纯浏览器、无外部依赖；不触碰 DOM；localStorage 的读写仍由 app.js 通过
//     engine.saveV2/loadV2 完成（镜像键仍是 SAVE_KEY_V2，本文件不新增 localStorage 键）。
//   - IndexedDB：database = wuxia-daily (version 1)，object store = saves (keyPath: 'key')，
//     只存一条主存档记录：
//       { key: 'wuxia-daily-save-v2', state, updatedAt, version: 1, savedAt }
//     updatedAt 取 state.updatedAt，缺失时取 Date.now()；version 是记录格式版本（不是游戏存档版本）。
//   - 所有对外函数都不抛异常、不产生未捕获 Promise rejection：失败返回 null/false，由调用方回退。
//   - 打开失败 / 被阻塞 / 超时 / 隐私模式 / QuotaExceeded / 读写异常 / 记录缺失 / 版本不符
//     都优雅降级：读不到就返回 null（app 回退 localStorage），写不进就返回 false（localStorage 仍成功）。
//   - 写入通过内部串行队列执行；同一 key 按调用顺序落盘，最后一次写入生效。
//   - 迁移策略（loadBestSave）：
//       1. 读取 IndexedDB 记录并用与 engine.loadV2 等价的结构校验；
//       2. IndexedDB 合法且 updatedAt 严格大于 localStorage（或 localStorage 缺失）→ 以 IndexedDB 为准；
//       3. localStorage 合法且不比 IndexedDB 旧（严格更新，或两者时间相同）→ 以 localStorage 为准；
//          当 localStorage 更新或 IndexedDB 缺失/损坏时，把 localStorage 存档迁移/覆盖进 IndexedDB。
//          时间相同取 localStorage：localStorage 是同步写、IndexedDB 是异步镜像，同毫秒内连续保存时
//          可避免读到尚未刷新的 IndexedDB 旧内容；之后 app 进入游戏会 persist 双写刷新两者。
//       4. 两者都没有 → null。
//   - 记录损坏/版本不符时 loadIdbSave 返回 null 并 console.warn；loadBestSave 会尝试用合法的
//     localStorage 存档覆盖修复损坏记录。
import { SAVE_KEY_V2 } from './content.js';

export const IDB_NAME = 'wuxia-daily';
export const IDB_VERSION = 1;
export const IDB_STORE = 'saves';
export const IDB_RECORD_KEY = SAVE_KEY_V2;
export const IDB_RECORD_VERSION = 1;

const OPEN_TIMEOUT_MS = 2500;
const READ_TIMEOUT_MS = 2500;
const WRITE_TIMEOUT_MS = 5000;
const OPEN_RETRY_COOLDOWN_MS = 1500;

/* ============================================================
   基础工具
   ============================================================ */

const warned = new Set();

function warnOnce(tag, ...args) {
  if (warned.has(tag)) return;
  warned.add(tag);
  try { console.warn('[武侠的日常][存档]', ...args); } catch { /* ignore */ }
}

function warnCorrupt(reason) {
  try { console.warn(`[武侠的日常][存档] IndexedDB 存档损坏/不可用，已忽略：${reason}`); } catch { /* ignore */ }
}

function describeError(err) {
  if (!err) return '未知错误';
  const name = String(err.name || '');
  const message = String(err.message || '');
  if (name === 'QuotaExceededError') return '本机存储空间不足（QuotaExceededError）';
  return [name, message].filter(Boolean).join(': ') || String(err);
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function toTimestamp(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function idbSupported() {
  try {
    return typeof globalThis.indexedDB !== 'undefined' && !!globalThis.indexedDB;
  } catch {
    return false;
  }
}

/** structuredClone 优先；失败退回 JSON 往返（state 是纯 JSON 数据）；再失败返回 null。 */
function cloneForIdb(value) {
  try {
    if (typeof globalThis.structuredClone === 'function') return globalThis.structuredClone(value);
  } catch (err) {
    warnOnce('clone-fallback', 'structuredClone 失败，改用 JSON 往返', err);
  }
  try { return JSON.parse(JSON.stringify(value)); } catch (err) {
    warnOnce('clone-fail', '存档数据无法序列化，跳过 IndexedDB 写入', err);
    return null;
  }
}

/* ============================================================
   存档结构校验（与 engine.loadV2 的结构检查/缺省补全保持一致；不修改 engine API）
   ============================================================ */

/** 是否具备 saveV2 的“可保存”最低条件（与 saveV2 的校验一致：有 v2 与 profile 即可保存）。 */
export function canSaveV2State(state) {
  return isPlainObject(state) && isPlainObject(state.v2) && isPlainObject(state.profile);
}

/**
 * 校验并补全读出的 v2 存档。结构与 engine.loadV2 一致：
 * 必须有 v2 / profile / v2.world / v2.world.npcs 数组 / v2.player；缺省数组字段补空。
 * 非法返回 null。返回原对象（与 loadV2 一样就地补全）。
 */
export function normalizeV2State(value) {
  if (!isPlainObject(value)) return null;
  if (!value.v2 || !value.profile || !value.v2.world || !Array.isArray(value.v2.world.npcs)) return null;
  if (!value.v2.player || typeof value.v2.player !== 'object') return null;
  if (!Array.isArray(value.v2.world.factions)) value.v2.world.factions = [];
  if (!Array.isArray(value.v2.world.gossip)) value.v2.world.gossip = [];
  if (!Array.isArray(value.v2.world.pendingEvents)) value.v2.world.pendingEvents = [];
  if (!Array.isArray(value.v2.log)) value.v2.log = [];
  if (!Array.isArray(value.v2.endingHistory)) value.v2.endingHistory = [];
  if (value.v2.pendingEnding === undefined) value.v2.pendingEnding = null;
  if (value.v2.pendingSuccession === undefined) value.v2.pendingSuccession = null;
  // 与 engine.loadV2 的缺省补全保持同步（新增字段时需两边一起加）
  if (!Array.isArray(value.v2.player.properties)) value.v2.player.properties = [];
  if (!value.v2.player.flags || typeof value.v2.player.flags !== 'object') value.v2.player.flags = {};
  if (!Array.isArray(value.v2.player.exPartnerIds)) value.v2.player.exPartnerIds = [];
  return value;
}

/** 解析一条 IndexedDB 记录；失败返回 { ok:false, reason }。 */
function parseSaveRecord(record) {
  if (!isPlainObject(record)) return { ok: false, reason: '记录不是对象' };
  if (record.key !== undefined && record.key !== IDB_RECORD_KEY) {
    return { ok: false, reason: `记录 key 不符（${String(record.key)}）` };
  }
  const recordVersion = Number(record.version);
  if (recordVersion !== IDB_RECORD_VERSION) {
    return { ok: false, reason: `记录版本不符（${String(record.version)}）` };
  }
  let rawState = record.state;
  if (typeof rawState === 'string') {
    try { rawState = JSON.parse(rawState); } catch { return { ok: false, reason: 'state JSON 解析失败' }; }
  }
  const state = normalizeV2State(rawState);
  if (!state) return { ok: false, reason: 'state 结构不合法（缺少 v2/profile/world/player）' };
  const updatedAt = toTimestamp(record.updatedAt) || toTimestamp(state.updatedAt);
  return {
    ok: true,
    state,
    updatedAt,
    savedAt: toTimestamp(record.savedAt),
  };
}

/* ============================================================
   打开数据库
   ============================================================ */

let dbPromise = null;
let dbOpenFailedAt = 0;

function openDbInternal() {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const finish = (db) => {
      if (settled) {
        // 超时/阻塞后才成功：关闭连接，避免泄漏；下次调用会重新打开
        if (db) { try { db.close(); } catch { /* ignore */ } }
        return;
      }
      settled = true;
      if (timer) { clearTimeout(timer); timer = 0; }
      resolve(db || null);
    };
    let req;
    try {
      req = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);
    } catch (err) {
      warnOnce('open-throw', 'IndexedDB 打开失败，回退 localStorage', err);
      finish(null);
      return;
    }
    timer = setTimeout(() => {
      warnOnce('open-timeout', `IndexedDB 打开超时（>${OPEN_TIMEOUT_MS}ms），暂回退 localStorage`);
      finish(null);
    }, OPEN_TIMEOUT_MS);
    req.onupgradeneeded = () => {
      try {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      } catch (err) {
        warnOnce('open-upgrade', 'IndexedDB 初始化 object store 失败', err);
      }
    };
    req.onblocked = () => {
      warnOnce('open-blocked', 'IndexedDB 打开被其他页面阻塞，暂回退 localStorage');
      finish(null);
    };
    req.onerror = () => {
      warnOnce('open-error', 'IndexedDB 打开失败，回退 localStorage', req.error);
      finish(null);
    };
    req.onsuccess = () => {
      const db = req.result;
      if (settled) {
        try { db.close(); } catch { /* ignore */ }
        return;
      }
      try {
        db.onversionchange = () => {
          try { db.close(); } catch { /* ignore */ }
          if (dbPromise) dbPromise = null;
        };
        db.onclose = () => {
          if (dbPromise) dbPromise = null;
        };
      } catch { /* ignore */ }
      finish(db);
    };
  });
}

/**
 * 打开（并按需创建）IndexedDB。返回 Promise<IDBDatabase|null>；任何失败都 resolve(null)，不 reject。
 * 首次成功打开后缓存连接；失败后 1.5s 内不重复尝试，避免阻塞式重试。
 */
export function openSaveDb() {
  if (dbPromise) return dbPromise;
  if (!idbSupported()) return Promise.resolve(null);
  if (dbOpenFailedAt && Date.now() - dbOpenFailedAt < OPEN_RETRY_COOLDOWN_MS) return Promise.resolve(null);
  const attempt = openDbInternal();
  dbPromise = attempt.then((db) => {
    if (!db) {
      dbPromise = null;
      dbOpenFailedAt = Date.now();
    }
    return db;
  }).catch((err) => {
    warnOnce('open-reject', 'IndexedDB 打开异常，回退 localStorage', err);
    dbPromise = null;
    dbOpenFailedAt = Date.now();
    return null;
  });
  return dbPromise;
}

/* ============================================================
   底层读写（不排队；写操作由 enqueueWrite 串行化）
   ============================================================ */

function readRecordRaw() {
  return openSaveDb().then((db) => {
    if (!db) return { available: false, ok: false, record: null, error: null };
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const done = (result) => {
        if (settled) return;
        settled = true;
        if (timer) { clearTimeout(timer); timer = 0; }
        resolve(result);
      };
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_RECORD_KEY);
        timer = setTimeout(() => {
          warnOnce('read-timeout', 'IndexedDB 读取超时，回退 localStorage');
          done({ available: true, ok: false, record: null, error: new Error('读取超时') });
        }, READ_TIMEOUT_MS);
        req.onsuccess = () => {
          done({ available: true, ok: true, record: req.result ?? null, error: null });
        };
        req.onerror = () => {
          done({ available: true, ok: false, record: null, error: req.error || new Error('读取失败') });
        };
        tx.onerror = () => {
          done({ available: true, ok: false, record: null, error: tx.error || new Error('读取事务失败') });
        };
        tx.onabort = () => {
          done({ available: true, ok: false, record: null, error: tx.error || new Error('读取事务中止') });
        };
      } catch (err) {
        done({ available: true, ok: false, record: null, error: err });
      }
    });
  }).catch((err) => ({ available: false, ok: false, record: null, error: err }));
}

function putRecordRaw(record) {
  return openSaveDb().then((db) => {
    if (!db) return { ok: false, unavailable: true, error: null };
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const done = (result) => {
        if (settled) return;
        settled = true;
        if (timer) { clearTimeout(timer); timer = 0; }
        resolve(result);
      };
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        timer = setTimeout(() => {
          done({ ok: false, unavailable: false, error: new Error('写入超时') });
        }, WRITE_TIMEOUT_MS);
        tx.oncomplete = () => done({ ok: true, unavailable: false, error: null });
        tx.onerror = () => done({ ok: false, unavailable: false, error: tx.error || new Error('写入事务失败') });
        tx.onabort = () => done({ ok: false, unavailable: false, error: tx.error || new Error('写入事务中止') });
        let req;
        try {
          req = store.put(record);
        } catch (err) {
          done({ ok: false, unavailable: false, error: err });
          try { tx.abort(); } catch { /* ignore */ }
          return;
        }
        req.onerror = () => {
          done({ ok: false, unavailable: false, error: req.error || new Error('写入失败') });
        };
      } catch (err) {
        done({ ok: false, unavailable: false, error: err });
      }
    });
  }).catch((err) => ({ ok: false, unavailable: false, error: err }));
}

function deleteRecordRaw() {
  return openSaveDb().then((db) => {
    if (!db) return { ok: false, unavailable: true, error: null };
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const done = (result) => {
        if (settled) return;
        settled = true;
        if (timer) { clearTimeout(timer); timer = 0; }
        resolve(result);
      };
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        timer = setTimeout(() => {
          done({ ok: false, unavailable: false, error: new Error('删除超时') });
        }, WRITE_TIMEOUT_MS);
        tx.oncomplete = () => done({ ok: true, unavailable: false, error: null });
        tx.onerror = () => done({ ok: false, unavailable: false, error: tx.error || new Error('删除事务失败') });
        tx.onabort = () => done({ ok: false, unavailable: false, error: tx.error || new Error('删除事务中止') });
        tx.objectStore(IDB_STORE).delete(IDB_RECORD_KEY);
      } catch (err) {
        done({ ok: false, unavailable: false, error: err });
      }
    });
  }).catch((err) => ({ ok: false, unavailable: false, error: err }));
}

/* ---------- 写队列：所有 IndexedDB 写入（保存/迁移/清除）按调用顺序串行 ---------- */

let writeChain = Promise.resolve();

function enqueueWrite(task) {
  const run = writeChain.then(task, task);
  writeChain = run.then(() => undefined, () => undefined);
  return run.catch((err) => {
    warnOnce('write-queue', 'IndexedDB 写入队列异常', err);
    return { ok: false, unavailable: false, error: err };
  });
}

/* ============================================================
   可选：请求持久化存储权限（不阻塞、不主动弹窗；Firefox 会弹授权框，跳过）
   ============================================================ */

let persistenceAsked = false;

function maybeRequestPersistence() {
  if (persistenceAsked) return;
  persistenceAsked = true;
  try {
    const nav = globalThis.navigator;
    const storage = nav && nav.storage;
    if (!storage || typeof storage.persist !== 'function') return;
    // Firefox 的 persist() 可能弹出授权提示；按“不要主动弹窗”的要求跳过。
    if (/\bFirefox\//.test(String(nav.userAgent || ''))) return;
    Promise.resolve(typeof storage.persisted === 'function' ? storage.persisted() : false)
      .then((already) => (already ? true : storage.persist()))
      .catch(() => false);
  } catch { /* ignore */ }
}

/* ============================================================
   对外 API
   ============================================================ */

/**
 * 读取 IndexedDB 主存档。
 * @returns {Promise<{state: object, updatedAt: number} | null>} 无记录/损坏/版本不符/不可用时为 null。
 *          记录损坏、解析失败、版本不符时 console.warn；记录缺失不告警。
 */
export async function loadIdbSave() {
  try {
    const raw = await readRecordRaw();
    if (!raw.available) return null;
    if (!raw.ok) {
      warnOnce('read-fail', 'IndexedDB 读取存档失败，回退 localStorage', raw.error);
      return null;
    }
    if (!raw.record) return null;
    const parsed = parseSaveRecord(raw.record);
    if (!parsed.ok) {
      warnCorrupt(parsed.reason);
      return null;
    }
    return { state: parsed.state, updatedAt: parsed.updatedAt || parsed.state.updatedAt || 0 };
  } catch (err) {
    warnOnce('load-exception', 'IndexedDB 读取存档异常，回退 localStorage', err);
    return null;
  }
}

/**
 * 写入 IndexedDB 主存档。
 * 同步捕获快照（structuredClone），再进入串行写队列；调用后继续修改 state 不会影响本次写入。
 * @returns {Promise<boolean>} 成功落盘 true；不可用/校验失败/QuotaExceeded/超时等 false（不抛出）。
 */
export async function saveIdbState(state) {
  try {
    if (!canSaveV2State(state)) return false;
    const updatedAt = toTimestamp(state.updatedAt) || Date.now();
    const snapshot = cloneForIdb(state);
    if (!snapshot) return false;
    if (!isPlainObject(snapshot)) return false;
    if (toTimestamp(snapshot.updatedAt) !== updatedAt) snapshot.updatedAt = updatedAt;
    const record = {
      key: IDB_RECORD_KEY,
      state: snapshot,
      updatedAt,
      version: IDB_RECORD_VERSION,
      savedAt: Date.now(),
    };
    const result = await enqueueWrite(() => putRecordRaw(record));
    if (result && result.ok) {
      maybeRequestPersistence();
      return true;
    }
    if (result && result.error) {
      warnOnce('write-fail', `IndexedDB 写入失败（${describeError(result.error)}），已回退 localStorage`, result.error);
    }
    return false;
  } catch (err) {
    warnOnce('save-exception', 'IndexedDB 写入存档异常', err);
    return false;
  }
}

/**
 * 清除 IndexedDB 主存档（幂等；无记录时仍返回 true）。
 * @returns {Promise<boolean>} 删除成功或本就没有记录 true；IndexedDB 不可用/失败 false。
 */
export async function clearIdbSave() {
  try {
    const result = await enqueueWrite(() => deleteRecordRaw());
    if (result && result.ok) return true;
    if (result && result.error) {
      warnOnce('clear-fail', `IndexedDB 清除存档失败（${describeError(result.error)}）`, result.error);
    }
    return false;
  } catch (err) {
    warnOnce('clear-exception', 'IndexedDB 清除存档异常', err);
    return false;
  }
}

/** 队列内复查并写入 localStorage 的较新存档；不会用旧存档覆盖较新的 IndexedDB 记录。 */
async function writeLocalToIdb(state, updatedAt) {
  try {
    const snapshot = cloneForIdb(state);
    if (!snapshot) return false;
    const at = toTimestamp(updatedAt) || toTimestamp(snapshot.updatedAt) || Date.now();
    const record = {
      key: IDB_RECORD_KEY,
      state: snapshot,
      updatedAt: at,
      version: IDB_RECORD_VERSION,
      savedAt: Date.now(),
    };
    const result = await enqueueWrite(async () => {
      // 队列内复查：迁移/覆盖期间若有更新的写入排队在前，则不降级覆盖。
      const read = await readRecordRaw();
      if (read.available && read.ok && read.record) {
        const existing = parseSaveRecord(read.record);
        if (existing.ok && existing.updatedAt >= record.updatedAt) {
          return { ok: true, skipped: true, error: null };
        }
      }
      return putRecordRaw(record);
    });
    if (result && result.ok) {
      if (!result.skipped) maybeRequestPersistence();
      return !result.skipped;
    }
    if (result && result.error) {
      warnOnce('migrate-fail', `localStorage 存档迁移入 IndexedDB 失败（${describeError(result.error)}），已保留镜像`, result.error);
    }
    return false;
  } catch (err) {
    warnOnce('migrate-exception', 'localStorage 存档迁移异常', err);
    return false;
  }
}

/**
 * 比较 IndexedDB 与 localStorage，返回最新/最可靠的存档，并把 localStorage 存档迁移/覆盖进 IndexedDB。
 * 调用方负责把 localState 从 localStorage 合法读取出来（engine.loadV2 已校验；本函数会再校验一次，
 * 旧版本/坏 JSON 对应的 null 或非法对象会被忽略）。
 *
 * @param {{ localState?: object|null, localUpdatedAt?: number|null }} [opts]
 * @returns {Promise<{state: object, updatedAt: number, source: 'idb'|'local', migrated: boolean} | null>}
 *   - source='idb'：IndexedDB 严格更新（或 localStorage 缺失）；
 *   - source='local'：localStorage 更新/相同（或 IndexedDB 缺失/损坏）；migrated 表示是否已写入 IndexedDB；
 *   - 两者都没有合法存档时返回 null。
 */
export async function loadBestSave({ localState = null, localUpdatedAt = null } = {}) {
  try {
    let local = null;
    try { local = normalizeV2State(localState); } catch { local = null; }
    const localRawAt = local ? (toTimestamp(localUpdatedAt) || toTimestamp(local.updatedAt)) : 0;
    const localAt = local ? (localRawAt || Date.now()) : 0;

    const idbLoaded = await loadIdbSave();
    const idbAt = idbLoaded ? (toTimestamp(idbLoaded.updatedAt) || toTimestamp(idbLoaded.state?.updatedAt)) : 0;

    // 1) IndexedDB 有合法存档且严格更新（或 localStorage 没有合法存档）→ 以 IndexedDB 为准
    if (idbLoaded && (!local || idbAt > localRawAt)) {
      return { state: idbLoaded.state, updatedAt: idbAt, source: 'idb', migrated: false };
    }

    // 2) localStorage 有合法存档 → 返回它；IndexedDB 缺失/较旧时迁移或覆盖
    if (local) {
      let migrated = false;
      if (!idbLoaded || localRawAt > idbAt) {
        migrated = await writeLocalToIdb(local, localAt);
      }
      return { state: local, updatedAt: localAt, source: 'local', migrated };
    }

    return null;
  } catch (err) {
    warnOnce('best-exception', '比较本机存档异常，回退 localStorage', err);
    return null;
  }
}

/**
 * IndexedDB 自检信息（不抛出；无记录/不可用也返回可读状态）。
 * 可用于调试与端到端测试。
 */
export async function getIdbMeta() {
  const meta = {
    supported: false,
    available: false,
    dbName: IDB_NAME,
    dbVersion: IDB_VERSION,
    storeName: IDB_STORE,
    recordKey: IDB_RECORD_KEY,
    recordVersion: IDB_RECORD_VERSION,
    hasRecord: false,
    corrupted: false,
    updatedAt: null,
    savedAt: null,
    stateUpdatedAt: null,
    name: null,
    stage: null,
    monthIndex: null,
    day: null,
    energy: null,
    npcs: null,
    liveNpcs: null,
    reason: null,
  };
  try {
    meta.supported = idbSupported();
    if (!meta.supported) {
      meta.reason = 'indexedDB 不可用';
      return meta;
    }
    const raw = await readRecordRaw();
    meta.available = !!raw.available;
    if (!raw.available) {
      meta.reason = 'IndexedDB 打开失败';
      return meta;
    }
    if (!raw.ok) {
      meta.reason = describeError(raw.error);
      return meta;
    }
    if (!raw.record) return meta;
    meta.hasRecord = true;
    const parsed = parseSaveRecord(raw.record);
    if (!parsed.ok) {
      meta.corrupted = true;
      meta.reason = parsed.reason;
      meta.updatedAt = toTimestamp(raw.record?.updatedAt) || null;
      return meta;
    }
    const st = parsed.state;
    meta.updatedAt = parsed.updatedAt || null;
    meta.savedAt = parsed.savedAt || null;
    meta.stateUpdatedAt = toTimestamp(st.updatedAt) || null;
    meta.name = typeof st.name === 'string' ? st.name : null;
    meta.stage = typeof st.stage === 'string' ? st.stage : null;
    meta.monthIndex = Number.isFinite(Number(st.v2?.monthIndex)) ? Number(st.v2.monthIndex) : null;
    meta.day = Number.isFinite(Number(st.day)) ? Number(st.day) : null;
    meta.energy = Number.isFinite(Number(st.v2?.energy)) ? Number(st.v2.energy) : null;
    meta.npcs = Array.isArray(st.v2?.world?.npcs) ? st.v2.world.npcs.length : null;
    meta.liveNpcs = Array.isArray(st.v2?.world?.npcs)
      ? st.v2.world.npcs.filter((n) => n && n.alive !== false).length
      : null;
    return meta;
  } catch (err) {
    meta.reason = describeError(err);
    return meta;
  }
}
