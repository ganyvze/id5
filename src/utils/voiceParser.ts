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

/**
 * 解析中文语音或快捷指令，返回结构化可执行动作
 */
export function parseVoiceCommand(
  rawText: string,
  config: GameConfig,
  currentMap: MapConfig,
  lockedHunterId: string | null,
  options?: { preferBan?: boolean }
): ParsedVoiceAction {
  const text = rawText.trim();
  const normalized = normalizeSpeechTypos(text);

  if (!normalized) {
    return { type: 'unknown', raw: text };
  }

  // Ban 页专属：直接说角色名称即可禁用，无需前缀
  if (options?.preferBan) {
    for (const survivor of config.survivors) {
      const hit = [survivor.name, ...survivor.aliases].some((k) =>
        normalized.includes(k.toLowerCase())
      );
      if (hit) {
        return { type: 'ban_survivor', survivorId: survivor.id, name: survivor.name };
      }
    }
    for (const hunter of config.hunters) {
      const hit = [hunter.name, ...hunter.aliases].some((k) =>
        normalized.includes(k.toLowerCase())
      );
      if (hit) {
        return { type: 'ban_hunter', hunterId: hunter.id, name: hunter.name };
      }
    }
  }

  // 1. 对局控制
  if (/(开始对局|开局计时|开始计时|启动计时)/.test(normalized)) {
    return { type: 'match_control', action: 'start' };
  }
  if (/(暂停对局|暂停计时|停表)/.test(normalized)) {
    return { type: 'match_control', action: 'pause' };
  }
  if (/(重置对局|新对局|重新开始)/.test(normalized)) {
    return { type: 'match_control', action: 'reset' };
  }

  // 2. 阵营与模式切换
  if (/(切换求生者|我是求生者|求生者阵营)/.test(normalized)) {
    return { type: 'set_faction', faction: 'survivor' };
  }
  if (/(切换监管者|我是监管者|监管者阵营)/.test(normalized)) {
    return { type: 'set_faction', faction: 'hunter' };
  }
  if (/(开启殿堂|殿堂级)/.test(normalized)) {
    return { type: 'set_legendary', legendary: true };
  }
  if (/(关闭殿堂|普通局|非殿堂)/.test(normalized)) {
    return { type: 'set_legendary', legendary: false };
  }

  // 3. 重置/播报电机
  if (/(重置电机|清空电机|重置刷点|重设电机|清空刷点|清除标记|全部重置)/.test(normalized)) {
    return { type: 'reset_ciphers' };
  }
  if (/(播报电机|剩余电机|报电机|电机在哪)/.test(normalized)) {
    return { type: 'announce_ciphers' };
  }

  // 4. Ban 位与锁定监管
  const isBanIntent = /(ban|禁掉|禁用|禁了|禁|搬|办|班|扳|排掉|去掉)/i.test(text);
  const isLockHunterIntent = /(对面是|监管是|锁定监管|选了|是监管)/.test(normalized);

  if (isBanIntent) {
    for (const survivor of config.survivors) {
      const hit = [survivor.name, ...survivor.aliases].some((k) =>
        normalized.includes(k.toLowerCase())
      );
      if (hit) {
        return { type: 'ban_survivor', survivorId: survivor.id, name: survivor.name };
      }
    }
    for (const hunter of config.hunters) {
      const hit = [hunter.name, ...hunter.aliases].some((k) =>
        normalized.includes(k.toLowerCase())
      );
      if (hit) {
        return { type: 'ban_hunter', hunterId: hunter.id, name: hunter.name };
      }
    }
  }

  if (isLockHunterIntent) {
    for (const hunter of config.hunters) {
      const hit = [hunter.name, ...hunter.aliases].some((k) =>
        normalized.includes(k.toLowerCase())
      );
      if (hit) {
        return { type: 'lock_hunter', hunterId: hunter.id, name: hunter.name };
      }
    }
  }

  // 5. 电机点位标记（有电机 / 没电机 / 修完 / 遗产）
  const hasCipherIntent = /(有电机|刷了|刷机|有机器|有台|确认|刷点|有机|这里有|刷电机|有台机)/.test(normalized);
  const noCipherIntent = /(没电机|没刷|空机|没有电机|排除|没有|空的|没机|不刷|这里没有|无电机|没台)/.test(normalized);
  const doneCipherIntent = /(修完|修了|好了|开完|亮了|完成|修开|破译完|打完|修好|点亮|开好|修爆|开了|通电|修掉|开掉)/.test(normalized);
  const legacyCipherIntent = /(遗产|半台|摸过|留遗产|剩遗产|留了一半|修了半台|压了|半机|残机|摸了一半|进度机|压机)/.test(normalized);

  if (hasCipherIntent || noCipherIntent || doneCipherIntent || legacyCipherIntent) {
    let targetState: CipherMarkState = 'present';
    if (legacyCipherIntent) targetState = 'legacy';
    else if (doneCipherIntent) targetState = 'decoded';
    else if (noCipherIntent) targetState = 'absent';

    // 先按名称和别名匹配（长度降序避免“大房”误匹配“大房后”）
    const sortedPoints = [...currentMap.cipherPoints].sort((a, b) => b.name.length - a.name.length);
    for (const pt of sortedPoints) {
      const keywords = [pt.name, ...pt.aliases].sort((a, b) => b.length - a.length);
      if (keywords.some((k) => normalized.includes(k.toLowerCase()))) {
        return { type: 'mark_cipher', pointId: pt.id, pointName: pt.name, state: targetState };
      }
    }

    // 再按“X号”匹配
    const numMatch = normalized.match(/(\d+)\s*号/);
    if (numMatch) {
      const num = parseInt(numMatch[1], 10);
      const pt = currentMap.cipherPoints.find((p) => p.number === num);
      if (pt) {
        return { type: 'mark_cipher', pointId: pt.id, pointName: pt.name, state: targetState };
      }
    }
  }

  // 6. 特质冷却与自定义时间提醒（例如“一分钟后提醒我闪现”、“闪现加一分钟”、“闪现用了”）
  const customSeconds = extractDurationSeconds(text);
  const isReminderIntent = /(提醒|倒计时|闹钟|加一分钟|\+1|后好)/.test(normalized);

  // 先检查是否匹配某个特质
  for (const trait of config.traits) {
    const keywords = [trait.name, ...trait.aliases].sort((a, b) => b.length - a.length);
    if (keywords.some((k) => normalized.includes(k.toLowerCase()))) {
      return {
        type: 'trigger_trait',
        traitId: trait.id,
        customSeconds: isReminderIntent && customSeconds ? customSeconds : undefined,
        label: trait.name,
      };
    }
  }

  // 7. 角色技能匹配（优先当前锁定的监管者，再查其余监管和求生者）
  const orderedHunters = [...config.hunters].sort((a, b) => {
    if (a.id === lockedHunterId) return -1;
    if (b.id === lockedHunterId) return 1;
    return 0;
  });

  for (const hunter of orderedHunters) {
    for (const skill of hunter.skills) {
      const keywords = [skill.name, ...(skill.aliases ?? [])].sort((a, b) => b.length - a.length);
      if (keywords.some((k) => normalized.includes(k.toLowerCase()))) {
        return {
          type: 'trigger_skill',
          ownerName: hunter.name,
          skillId: skill.id,
          skillName: skill.name,
          cooldown: isReminderIntent && customSeconds ? customSeconds : skill.cooldown,
          alertBefore: config.defaultAlertBeforeSeconds,
        };
      }
    }
  }

  for (const survivor of config.survivors) {
    for (const skill of survivor.skills) {
      const keywords = [skill.name, ...(skill.aliases ?? [])].sort((a, b) => b.length - a.length);
      if (keywords.some((k) => normalized.includes(k.toLowerCase()))) {
        return {
          type: 'trigger_skill',
          ownerName: survivor.name,
          skillId: skill.id,
          skillName: skill.name,
          cooldown: isReminderIntent && customSeconds ? customSeconds : skill.cooldown,
          alertBefore: config.defaultAlertBeforeSeconds,
        };
      }
    }
  }

  // 8. 通用时间提醒（未命中具体角色/特质，如 “60秒后提醒我检查电机”）
  if (customSeconds && customSeconds > 0 && isReminderIntent) {
    const label = text
      .replace(/(\d+(?:\.\d+)?|半|十二|十一|十|[一二两三四五六七八九])\s*(分|分钟|秒)(?:后)?/g, '')
      .replace(/(提醒我|提醒|倒计时|闹钟)/g, '')
      .trim();
    return {
      type: 'add_reminder',
      label: label || '战术提醒',
      seconds: customSeconds,
    };
  }

  return { type: 'unknown', raw: text };
}
