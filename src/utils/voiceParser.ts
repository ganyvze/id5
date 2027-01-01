import type { CipherMarkState, Faction, GameConfig, MapConfig } from '../types/game';

export type ParsedVoiceAction =
  | { type: 'trigger_trait'; traitId: string; customSeconds?: number; label: string }
  | { type: 'trigger_skill'; ownerName: string; skillId: string; skillName: string; cooldown: number; alertBefore: number }
  | { type: 'add_reminder'; label: string; seconds: number }
  | { type: 'mark_cipher'; pointId: string; pointName: string; state: CipherMarkState }
  | { type: 'reset_ciphers' }
  | { type: 'announce_ciphers' }
  | { type: 'ban_survivor'; survivorId: string; name: string }
  | { type: 'ban_hunter'; hunterId: string; name: string }
  | { type: 'lock_hunter'; hunterId: string; name: string }
  | { type: 'set_faction'; faction: Faction }
  | { type: 'set_legendary'; legendary: boolean }
  | { type: 'match_control'; action: 'start' | 'pause' | 'reset' }
  | { type: 'unknown'; raw: string };

export interface ParseVoiceOptions {
  preferBan?: boolean;
}

const CHINESE_NUM_MAP: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12,
  半: 0.5,
};

/**
 * 提取中文/阿拉伯数字的相对时间（秒），如 “一分钟后” -> 60, “90秒” -> 90, “半分钟” -> 30
 */
export function extractDurationSeconds(text: string): number | null {
  const clean = text.replace(/\s+/g, '');

  // 分钟 + 可选秒数
  const minArabic = clean.match(/(\d+(?:\.\d+)?)\s*(?:分|分钟)/);
  if (minArabic) {
    return Math.round(parseFloat(minArabic[1]) * 60);
  }

  const minChinese = clean.match(/(半|十二|十一|十|[一二两三四五六七八九])\s*(?:分|分钟)/);
  if (minChinese) {
    const val = CHINESE_NUM_MAP[minChinese[1]];
    if (val !== undefined) return Math.round(val * 60);
  }

  const secArabic = clean.match(/(\d+)\s*秒/);
  if (secArabic) {
    return parseInt(secArabic[1], 10);
  }

  const secChinese = clean.match(/(十二|十一|十|[一二两三四五六七八九])\s*秒/);
  if (secChinese) {
    const val = CHINESE_NUM_MAP[secChinese[1]];
    if (val !== undefined) return val;
  }

  return null;
}

/**
 * 常见中文语音识别同音错别字纠偏表（第五人格术语与角色名）
 */
const ASR_CORRECTIONS: [RegExp, string][] = [
  // 特质
  [/(闪线|山现|删现|单现|散现|闪县|闪宪|闪鲜)/g, '闪现'],
  [/(传宋|川送|穿送|串送|传诵)/g, '传送'],
  [/(信奋|兴份|星奋|新奋)/g, '兴奋'],
  [/(寻视者|巡世者|寻事者|循视者|巡侍者)/g, '巡视者'],
  [/(房狗|防狗|仿狗|访狗)/g, '放狗'],
  [/(亏视者|窥事者|亏世者|魁视者)/g, '窥视者'],
  [/(差眼|插演|查眼)/g, '插眼'],
  [/(师长|诗常|试常|施常|时常|失场)/g, '失常'],
  // 求生者
  [/(先之|鲜知|掀知|纤知|先枝|仙知)/g, '先知'],
  [/(际司|继司|记司|计司|技司|寄司|济司|即司|季司|忌司)/g, '祭司'],
  [/(用兵|拥兵|永兵|涌兵|佣冰)/g, '佣兵'],
  [/(古懂商|古动商|股洞商|古董伤|鼓动商)/g, '古董商'],
  [/(掉酒师|调九师|掉九师|调酒诗|条酒师)/g, '调酒师'],
  [/(积械师|记械师|机泄师|击械师|机械诗)/g, '机械师'],
  [/(并患|病换|饼换|冰患)/g, '病患'],
  [/(击求手|机球手|基球手|鸡球手|急求手)/g, '击球手'],
  [/(钱锋|潜锋|签锋|前封|前峰)/g, '前锋'],
  [/(看探员|刊探员|勘碳员|砍探员|堪探员)/g, '勘探员'],
  [/(掉香师|调乡师|条香师|调香诗)/g, '调香师'],
  [/(手墓人|守木人|瘦墓人|首墓人|守目人)/g, '守墓人'],
  [/(昆重学者|昆虫学哲|困虫学者)/g, '昆虫学者'],
  [/(衣生|伊生|医升|依生)/g, '医生'],
  // 监管者
  [/(歌剧眼员|哥剧演员|歌巨演员|割剧演员)/g, '歌剧演员'],
  [/(时控之影|湿空之影|实空之影|时空之引|时空知影)/g, '时空之影'],
  [/(红夫仁|红敷人|宏夫人|洪夫人)/g, '红夫人'],
  [/(梦之女乌|猛之女巫|孟之女巫|梦知女巫|梦之女屋)/g, '梦之女巫'],
  [/(手夜人|守业人|收夜人|首夜人|守叶人)/g, '守夜人'],
  [/(余女|于女|语女|雨女|鱼女|愚女)/g, '渔女'],
  [/(二六号守卫|26号守胃|26号守位|26号手卫)/g, '26号守卫'],
  [/(掉刻家|雕科家|吊刻家|掉克家|雕刻加)/g, '雕刻家'],
  [/(红跌|红叠|洪蝶|虹蝶)/g, '红蝶'],
  [/(宿散之魂|素伞之魂|速散之魂|宿伞知魂|树伞之魂)/g, '宿伞之魂'],
  [/(破论|迫轮|魄轮|泼轮)/g, '破轮'],
  [/(基录员|季录员|鸡录员|记录元|记路员)/g, '记录员'],
  [/(引士|银士|阴士|隐室|隐事)/g, '隐士'],
  [/(十徒|食徒|时徒|史徒|使图)/g, '使徒'],
  // 电机 / 遗产 / Ban 术语
  [/(电击|垫机|电鸡|店机)/g, '电机'],
  [/(一产|移产|议产|遗惨|以产|宜产)/g, '遗产'],
  [/(帮帮|棒棒)/g, '邦邦'],
];

export function normalizeSpeechTypos(input: string): string {
  let out = input.replace(/[，。！？、,.!?；;：\s]+/g, '').toLowerCase();
  for (const [pattern, replacement] of ASR_CORRECTIONS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

const HAS_CIPHER_RE = /(有电机|刷了|刷机|有机器|有台机|有台|确认|刷点|有机|这里有|刷电机)/;
const NO_CIPHER_RE = /(没电机|没刷|空机|没有电机|排除|没有|空的|没机|不刷|这里没有|无电机|没台)/;
const DONE_CIPHER_RE = /(修完|修了|好了|开完|亮了|完成|修开|破译完|打完|修好|点亮|开好|修爆|开了|通电|修掉|开掉)/;
const LEGACY_CIPHER_RE = /(遗产|半台|摸过|留遗产|剩遗产|留了一半|修了半台|压了|半机|残机|摸了一半|进度机|压机)/;

const BAN_INTENT_RE = /(ban|禁掉|禁用|禁了|禁|搬|办|班|扳|排掉|去掉)/i;
const LOCK_HUNTER_INTENT_RE = /(对面是|监管是|锁定监管|选了|是监管)/;
const REMINDER_INTENT_RE = /(提醒|倒计时|闹钟|加一分钟|\+1|后好)/;
const SHARED_CONNECTOR_RE = /^(?:和|跟|与|及|还有|以及|加上|都|全|也|且|是)+$/;

const CONTROL_RULES: { pattern: RegExp; action: ParsedVoiceAction }[] = [
  { pattern: /(开始对局|开局计时|开始计时|启动计时)/, action: { type: 'match_control', action: 'start' } },
  { pattern: /(暂停对局|暂停计时|停表)/, action: { type: 'match_control', action: 'pause' } },
  { pattern: /(重置对局|新对局|重新开始)/, action: { type: 'match_control', action: 'reset' } },
  { pattern: /(切换求生者|我是求生者|求生者阵营)/, action: { type: 'set_faction', faction: 'survivor' } },
  { pattern: /(切换监管者|我是监管者|监管者阵营)/, action: { type: 'set_faction', faction: 'hunter' } },
  { pattern: /(开启殿堂|殿堂级)/, action: { type: 'set_legendary', legendary: true } },
  { pattern: /(关闭殿堂|普通局|非殿堂)/, action: { type: 'set_legendary', legendary: false } },
  { pattern: /(重置电机|清空电机|重置刷点|重设电机|清空刷点|清除标记|全部重置)/, action: { type: 'reset_ciphers' } },
  { pattern: /(播报电机|剩余电机|报电机|电机在哪)/, action: { type: 'announce_ciphers' } },
];

interface SpanMatch {
  start: number;
  end: number;
  priority: number;
  action: ParsedVoiceAction;
}

function overlaps(start: number, end: number, used: boolean[]): boolean {
  for (let i = start; i < end; i += 1) {
    if (used[i]) return true;
  }
  return false;
}

function markUsed(start: number, end: number, used: boolean[]): void {
  for (let i = start; i < end; i += 1) {
    used[i] = true;
  }
}

function detectCipherState(text: string): CipherMarkState | null {
  if (!text) return null;
  if (LEGACY_CIPHER_RE.test(text)) return 'legacy';
  if (DONE_CIPHER_RE.test(text)) return 'decoded';
  if (NO_CIPHER_RE.test(text)) return 'absent';
  if (HAS_CIPHER_RE.test(text)) return 'present';
  return null;
}

function actionDedupeKey(action: ParsedVoiceAction): string {
  switch (action.type) {
    case 'ban_survivor':
      return `ban_s:${action.survivorId}`;
    case 'ban_hunter':
      return `ban_h:${action.hunterId}`;
    case 'lock_hunter':
      return `lock:${action.hunterId}`;
    case 'mark_cipher':
      return `cipher:${action.pointId}:${action.state}`;
    case 'trigger_trait':
      return `trait:${action.traitId}:${action.customSeconds ?? 'default'}`;
    case 'trigger_skill':
      return `skill:${action.skillId}:${action.cooldown}`;
    case 'add_reminder':
      return `rem:${action.label}:${action.seconds}`;
    case 'match_control':
      return `ctrl:${action.action}`;
    case 'set_faction':
      return `fac:${action.faction}`;
    case 'set_legendary':
      return `leg:${action.legendary}`;
    default:
      return action.type;
  }
}

function dedupeActions(actions: ParsedVoiceAction[]): ParsedVoiceAction[] {
  const seen = new Set<string>();
  const result: ParsedVoiceAction[] = [];
  for (const act of actions) {
    if (act.type === 'unknown') continue;
    const key = actionDedupeKey(act);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(act);
  }
  return result;
}

/**
 * 将长语音按标点、空格和常见连接词拆分为多个子指令
 */
export function splitVoiceSegments(rawText: string): string[] {
  const prepared = rawText
    .trim()
    .replace(/\b(ban)\s+/gi, '$1')
    .replace(/(\d+)\s+(号)/g, '$1$2')
    .replace(/(\d+)\s+(分钟|分|秒)/g, '$1$2');

  if (!prepared) return [];

  const roughParts = prepared
    .split(/[，。！？、,.!?；;：\n]+|(?:然后|接着|再然后|还有|以及|并且|另外|顺便|同时|再来|再把|再将)|(?<=[\u4e00-\u9fa5a-z0-9])再(?=禁|ban|标|记|点|打)/i)
    .flatMap((part) => part.split(/\s+/))
    .map((part) => part.trim())
    .filter(Boolean);

  return roughParts;
}

/**
 * 在归一化文本中按出现顺序提取所有角色 Ban 指令（支持无前缀、无标点连续报人名）
 */
function extractBanMatches(
  normalized: string,
  config: GameConfig
): ParsedVoiceAction[] {
  interface CharacterEntry {
    keyword: string;
    orderPriority: number; // 求生者优先于监管者（同词长度时）
    action: ParsedVoiceAction;
  }

  const entries: CharacterEntry[] = [];
  for (const survivor of config.survivors) {
    const keys = [survivor.name, ...survivor.aliases];
    for (const k of keys) {
      const kw = k.toLowerCase();
      if (!kw) continue;
      entries.push({
        keyword: kw,
        orderPriority: 2,
        action: { type: 'ban_survivor', survivorId: survivor.id, name: survivor.name },
      });
    }
  }
  for (const hunter of config.hunters) {
    const keys = [hunter.name, ...hunter.aliases];
    for (const k of keys) {
      const kw = k.toLowerCase();
      if (!kw) continue;
      entries.push({
        keyword: kw,
        orderPriority: 1,
        action: { type: 'ban_hunter', hunterId: hunter.id, name: hunter.name },
      });
    }
  }

  entries.sort((a, b) => b.keyword.length - a.keyword.length || b.orderPriority - a.orderPriority);

  const used = new Array<boolean>(normalized.length).fill(false);
  const found: { start: number; action: ParsedVoiceAction }[] = [];

  for (const entry of entries) {
    let searchFrom = 0;
    while (searchFrom <= normalized.length - entry.keyword.length) {
      const idx = normalized.indexOf(entry.keyword, searchFrom);
      if (idx === -1) break;
      const end = idx + entry.keyword.length;
      if (!overlaps(idx, end, used)) {
        markUsed(idx, end, used);
        found.push({ start: idx, action: entry.action });
      }
      searchFrom = idx + 1;
    }
  }

  found.sort((a, b) => a.start - b.start);
  return dedupeActions(found.map((f) => f.action));
}

function findPointMentions(
  normalized: string,
  currentMap: MapConfig
): { start: number; end: number; pointId: string; pointName: string }[] {
  const candidates: { keyword: string; pointId: string; pointName: string }[] = [];
  for (const pt of currentMap.cipherPoints) {
    for (const k of [pt.name, ...pt.aliases]) {
      const kw = k.toLowerCase();
      if (!kw) continue;
      candidates.push({ keyword: kw, pointId: pt.id, pointName: pt.name });
    }
  }
  candidates.sort((a, b) => b.keyword.length - a.keyword.length);

  const used = new Array<boolean>(normalized.length).fill(false);
  const found: { start: number; end: number; pointId: string; pointName: string }[] = [];

  for (const cand of candidates) {
    let searchFrom = 0;
    while (searchFrom <= normalized.length - cand.keyword.length) {
      const idx = normalized.indexOf(cand.keyword, searchFrom);
      if (idx === -1) break;
      const end = idx + cand.keyword.length;
      if (!overlaps(idx, end, used)) {
        markUsed(idx, end, used);
        found.push({ start: idx, end, pointId: cand.pointId, pointName: cand.pointName });
      }
      searchFrom = idx + 1;
    }
  }

  // 再补充“X号”匹配
  const numRegex = /(\d+)号/g;
  let m: RegExpExecArray | null;
  while ((m = numRegex.exec(normalized)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (overlaps(start, end, used)) continue;
    const num = parseInt(m[1], 10);
    const pt = currentMap.cipherPoints.find((p) => p.number === num);
    if (pt) {
      markUsed(start, end, used);
      found.push({ start, end, pointId: pt.id, pointName: pt.name });
    }
  }

  found.sort((a, b) => a.start - b.start);
  return found;
}

function parseSingleSegment(
  rawSegment: string,
  config: GameConfig,
  currentMap: MapConfig,
  lockedHunterId: string | null,
  preferBan: boolean,
  inheritBan: boolean
): { actions: ParsedVoiceAction[]; hasBanIntent: boolean } {
  const text = rawSegment.trim();
  const normalized = normalizeSpeechTypos(text);
  if (!normalized) return { actions: [], hasBanIntent: false };

  // Ban 页专属：直接按顺序识别多个角色名
  if (preferBan) {
    const banActions = extractBanMatches(normalized, config);
    if (banActions.length > 0) {
      return { actions: banActions, hasBanIntent: true };
    }
  }

  const hasBanIntent = BAN_INTENT_RE.test(text);
  const customSeconds = extractDurationSeconds(text);
  const isReminderIntent = REMINDER_INTENT_RE.test(normalized);

  // 如果整段是明确的 Ban 意图且不包含电机/特质/控制关键字
  const hasAnyCipherIntent =
    HAS_CIPHER_RE.test(normalized) ||
    NO_CIPHER_RE.test(normalized) ||
    DONE_CIPHER_RE.test(normalized) ||
    LEGACY_CIPHER_RE.test(normalized);

  if (hasBanIntent && !hasAnyCipherIntent) {
    const banActions = extractBanMatches(normalized, config);
    if (banActions.length > 0) {
      return { actions: banActions, hasBanIntent: true };
    }
  }

  const used = new Array<boolean>(normalized.length).fill(false);
  const spanMatches: SpanMatch[] = [];

  // 1. 对局控制 / 阵营 / 电机重置与播报
  for (const rule of CONTROL_RULES) {
    const re = new RegExp(rule.pattern.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(normalized)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!overlaps(start, end, used)) {
        markUsed(start, end, used);
        spanMatches.push({ start, end, priority: 100, action: rule.action });
      }
    }
  }

  // 2. 锁定监管意图
  if (LOCK_HUNTER_INTENT_RE.test(normalized)) {
    const hunterKeys = config.hunters
      .flatMap((h) => [h.name, ...h.aliases].map((k) => ({ k: k.toLowerCase(), hunter: h })))
      .filter((x) => x.k)
      .sort((a, b) => b.k.length - a.k.length);

    for (const item of hunterKeys) {
      const idx = normalized.indexOf(item.k);
      if (idx !== -1 && !overlaps(idx, idx + item.k.length, used)) {
        markUsed(idx, idx + item.k.length, used);
        spanMatches.push({
          start: idx,
          end: idx + item.k.length,
          priority: 90,
          action: { type: 'lock_hunter', hunterId: item.hunter.id, name: item.hunter.name },
        });
        break;
      }
    }
  }

  // 3. 电机点位（支持同一句无标点连续报多个点位，以及“大房和小木屋都有电机”共享状态）
  if (hasAnyCipherIntent) {
    const points = findPointMentions(normalized, currentMap);
    const pointStates: (CipherMarkState | null)[] = points.map((pt, i) => {
      const prevEnd = i === 0 ? 0 : points[i - 1].end;
      const nextStart = i === points.length - 1 ? normalized.length : points[i + 1].start;
      const afterSlice = normalized.slice(pt.end, nextStart);
      const afterState = detectCipherState(afterSlice);
      if (afterState) return afterState;

      // 如果是“大房和小木屋都有电机”，后面紧跟连接词时先留空等待向后继承
      if (i < points.length - 1 && SHARED_CONNECTOR_RE.test(afterSlice)) {
        return null;
      }

      const beforeSlice = normalized.slice(prevEnd, pt.start);
      return detectCipherState(beforeSlice);
    });

    // 向后继承共享状态（例如“大房和小木屋都有电机”）
    for (let i = pointStates.length - 2; i >= 0; i -= 1) {
      if (pointStates[i] === null && pointStates[i + 1] !== null) {
        const between = normalized.slice(points[i].end, points[i + 1].start);
        if (between === '' || SHARED_CONNECTOR_RE.test(between)) {
          pointStates[i] = pointStates[i + 1];
        }
      }
    }

    // 向前兜底继承（例如“修了大房和小木屋”）
    for (let i = 1; i < pointStates.length; i += 1) {
      if (pointStates[i] === null && pointStates[i - 1] !== null) {
        const between = normalized.slice(points[i - 1].end, points[i].start);
        if (between === '' || SHARED_CONNECTOR_RE.test(between)) {
          pointStates[i] = pointStates[i - 1];
        }
      }
    }

    for (let i = 0; i < points.length; i += 1) {
      const state = pointStates[i];
      if (!state) continue;
      const pt = points[i];
      if (!overlaps(pt.start, pt.end, used)) {
        markUsed(pt.start, pt.end, used);
        spanMatches.push({
          start: pt.start,
          end: pt.end,
          priority: 80,
          action: {
            type: 'mark_cipher',
            pointId: pt.pointId,
            pointName: pt.pointName,
            state,
          },
        });
      }
    }
  }

  // 4. 辅助特质（支持同一句连续说多个，例如“闪现用了传送用了”）
  const traitEntries = config.traits
    .flatMap((trait) =>
      [trait.name, ...trait.aliases]
        .filter(Boolean)
        .map((k) => ({ kw: k.toLowerCase(), trait }))
    )
    .sort((a, b) => b.kw.length - a.kw.length);

  for (const entry of traitEntries) {
    let searchFrom = 0;
    while (searchFrom <= normalized.length - entry.kw.length) {
      const idx = normalized.indexOf(entry.kw, searchFrom);
      if (idx === -1) break;
      const end = idx + entry.kw.length;
      if (!overlaps(idx, end, used)) {
        markUsed(idx, end, used);
        spanMatches.push({
          start: idx,
          end,
          priority: 70,
          action: {
            type: 'trigger_trait',
            traitId: entry.trait.id,
            customSeconds: isReminderIntent && customSeconds ? customSeconds : undefined,
            label: entry.trait.name,
          },
        });
      }
      searchFrom = idx + 1;
    }
  }

  // 5. 角色技能（优先当前锁定监管者）
  const orderedHunters = [...config.hunters].sort((a, b) => {
    if (a.id === lockedHunterId) return -1;
    if (b.id === lockedHunterId) return 1;
    return 0;
  });

  const skillEntries: {
    kw: string;
    ownerPriority: number;
    ownerName: string;
    skillId: string;
    skillName: string;
    cooldown: number;
  }[] = [];

  for (const hunter of orderedHunters) {
    const ownerPriority = hunter.id === lockedHunterId ? 3 : 2;
    for (const skill of hunter.skills) {
      for (const k of [skill.name, ...(skill.aliases ?? [])]) {
        const kw = k.toLowerCase();
        if (!kw) continue;
        skillEntries.push({
          kw,
          ownerPriority,
          ownerName: hunter.name,
          skillId: skill.id,
          skillName: skill.name,
          cooldown: skill.cooldown,
        });
      }
    }
  }
  for (const survivor of config.survivors) {
    for (const skill of survivor.skills) {
      for (const k of [skill.name, ...(skill.aliases ?? [])]) {
        const kw = k.toLowerCase();
        if (!kw) continue;
        skillEntries.push({
          kw,
          ownerPriority: 1,
          ownerName: survivor.name,
          skillId: skill.id,
          skillName: skill.name,
          cooldown: skill.cooldown,
        });
      }
    }
  }

  skillEntries.sort((a, b) => b.kw.length - a.kw.length || b.ownerPriority - a.ownerPriority);

  for (const entry of skillEntries) {
    let searchFrom = 0;
    while (searchFrom <= normalized.length - entry.kw.length) {
      const idx = normalized.indexOf(entry.kw, searchFrom);
      if (idx === -1) break;
      const end = idx + entry.kw.length;
      if (!overlaps(idx, end, used)) {
        markUsed(idx, end, used);
        spanMatches.push({
          start: idx,
          end,
          priority: 60,
          action: {
            type: 'trigger_skill',
            ownerName: entry.ownerName,
            skillId: entry.skillId,
            skillName: entry.skillName,
            cooldown: isReminderIntent && customSeconds ? customSeconds : entry.cooldown,
            alertBefore: config.defaultAlertBeforeSeconds,
          },
        });
      }
      searchFrom = idx + 1;
    }
  }

  // 6. 如果整段未匹配任何常规指令，但前一段是 Ban 意图，尝试续接 Ban 角色名
  if (spanMatches.length === 0 && (hasBanIntent || inheritBan)) {
    const banActions = extractBanMatches(normalized, config);
    if (banActions.length > 0) {
      return { actions: banActions, hasBanIntent: true };
    }
  }

  // 7. 通用时间提醒（未命中具体特质/技能时）
  if (spanMatches.length === 0 && customSeconds && customSeconds > 0 && isReminderIntent) {
    const label = text
      .replace(/(\d+(?:\.\d+)?|半|十二|十一|十|[一二两三四五六七八九])\s*(分|分钟|秒)(?:后)?/g, '')
      .replace(/(提醒我|提醒|倒计时|闹钟)/g, '')
      .trim();
    return {
      actions: [
        {
          type: 'add_reminder',
          label: label || '战术提醒',
          seconds: customSeconds,
        },
      ],
      hasBanIntent: false,
    };
  }

  spanMatches.sort((a, b) => a.start - b.start);
  return {
    actions: dedupeActions(spanMatches.map((m) => m.action)),
    hasBanIntent,
  };
}

/**
 * 一次性解析语音中的多个连续指令，按说出顺序返回可执行动作数组
 */
export function parseVoiceCommands(
  rawText: string,
  config: GameConfig,
  currentMap: MapConfig,
  lockedHunterId: string | null,
  options?: ParseVoiceOptions
): ParsedVoiceAction[] {
  const preferBan = Boolean(options?.preferBan);
  const segments = splitVoiceSegments(rawText);
  if (segments.length === 0) return [];

  const allActions: ParsedVoiceAction[] = [];
  let carryBan = false;

  for (const seg of segments) {
    const res = parseSingleSegment(seg, config, currentMap, lockedHunterId, preferBan, carryBan);
    if (res.actions.length > 0) {
      allActions.push(...res.actions);
      carryBan = res.hasBanIntent;
    } else if (BAN_INTENT_RE.test(seg)) {
      carryBan = true;
    }
  }

  // 若拆分后仍有跨段共享状态（如“大房、小木屋都有电机” -> ["大房", "小木屋都有电机"]）
  if (allActions.length === 0 || segments.length > 1) {
    const hasTrailingCipher = allActions.some((a) => a.type === 'mark_cipher');
    if (hasTrailingCipher && segments.length > 1) {
      const fullRes = parseSingleSegment(rawText, config, currentMap, lockedHunterId, preferBan, false);
      if (fullRes.actions.length > allActions.length) {
        return dedupeActions(fullRes.actions);
      }
    }
  }

  // 兜底：若拆分导致跨片段词被拆开（如带空格的同音词），再用整段重试
  if (allActions.length === 0) {
    const fallback = parseSingleSegment(rawText, config, currentMap, lockedHunterId, preferBan, false);
    return dedupeActions(fallback.actions);
  }

  return dedupeActions(allActions);
}

/**
 * 解析中文语音或快捷指令，返回首个可执行动作（兼容单指令调用）
 */
export function parseVoiceCommand(
  rawText: string,
  config: GameConfig,
  currentMap: MapConfig,
  lockedHunterId: string | null,
  options?: ParseVoiceOptions
): ParsedVoiceAction {
  const actions = parseVoiceCommands(rawText, config, currentMap, lockedHunterId, options);
  return actions[0] ?? { type: 'unknown', raw: rawText.trim() };
}
