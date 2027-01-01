import type {
  CipherDeductionResult,
  CipherMarkState,
  CipherPoint,
  GameConfig,
  HunterPrediction,
  MapConfig,
} from '../types/game';

/**
 * 格式化秒数为 MM:SS
 */
export function formatMatchTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * 根据已知点位（有电机 / 已修完 / 没电机）推测整张地图的电机刷点模板与概率
 */
export function deduceCipherSpawns(
  map: MapConfig,
  marks: Record<string, CipherMarkState>
): CipherDeductionResult {
  const presentIds: string[] = [];
  const absentIds: string[] = [];
  const decodedIds: string[] = [];

  for (const point of map.cipherPoints) {
    const state = marks[point.id] ?? 'unknown';
    if (state === 'present' || state === 'legacy') {
      presentIds.push(point.id);
    } else if (state === 'decoded') {
      decodedIds.push(point.id);
    } else if (state === 'absent') {
      absentIds.push(point.id);
    }
  }

  // 已修完的点位也必然曾刷出电机
  const mustHaveIds = new Set([...presentIds, ...decodedIds]);
  const totalPresets = map.cipherPresets.length;

  const matchingPresets = map.cipherPresets.filter((preset) => {
    const activeSet = new Set(preset.activePointIds);
    for (const id of mustHaveIds) {
      if (!activeSet.has(id)) return false;
    }
    for (const id of absentIds) {
      if (activeSet.has(id)) return false;
    }
    return true;
  });

  const pointProbabilities: Record<string, number> = {};
  for (const point of map.cipherPoints) {
    if (matchingPresets.length === 0) {
      pointProbabilities[point.id] = 0;
    } else {
      const count = matchingPresets.filter((preset) =>
        preset.activePointIds.includes(point.id)
      ).length;
      pointProbabilities[point.id] = Math.round((count / matchingPresets.length) * 100);
    }
  }

  let status: CipherDeductionResult['status'] = 'empty';
  const hasAnyMark = mustHaveIds.size > 0 || absentIds.length > 0;
  if (matchingPresets.length === 0) {
    status = 'conflict';
  } else if (matchingPresets.length === 1) {
    status = 'locked';
  } else if (hasAnyMark) {
    status = 'narrowing';
  } else {
    status = 'empty';
  }

  // 找出信息增益最高的下一个待确认点（概率最接近 50%）
  let recommendedNextPoint: CipherPoint | null = null;
  if (matchingPresets.length > 1) {
    let bestDiff = Infinity;
    for (const point of map.cipherPoints) {
      const state = marks[point.id] ?? 'unknown';
      if (state !== 'unknown') continue;
      const prob = pointProbabilities[point.id];
      if (prob === 0 || prob === 100) continue;
      const diff = Math.abs(prob - 50);
      if (diff < bestDiff) {
        bestDiff = diff;
        recommendedNextPoint = point;
      }
    }
  }

  const confirmedSpawnIds =
    matchingPresets.length === 1
      ? [...matchingPresets[0].activePointIds]
      : map.cipherPoints
          .filter((p) => pointProbabilities[p.id] === 100)
          .map((p) => p.id);

  return {
    matchingPresets,
    totalPresets,
    status,
    pointProbabilities,
    recommendedNextPoint,
    presentCount: presentIds.length,
    absentCount: absentIds.length,
    decodedCount: decodedIds.length,
    confirmedSpawnIds,
  };
}

/**
 * 根据 Ban 位与地图推测监管可能选择的角色
 */
export function predictHuntersFromBans(
  config: GameConfig,
  params: {
    bannedHunterIds: string[];
    bannedSurvivorIds: string[];
    mapId: string;
    legendary: boolean;
  }
): HunterPrediction[] {
  const bannedHunterSet = new Set(params.bannedHunterIds);
  const bannedSurvivorSet = new Set(params.bannedSurvivorIds);
  const survivorMap = new Map(config.survivors.map((s) => [s.id, s]));
  const mapObj = config.maps.find((m) => m.id === params.mapId);

  const predictions: HunterPrediction[] = config.hunters.map((hunter) => {
    const isBanned = bannedHunterSet.has(hunter.id);
    if (isBanned) {
      return {
        hunter,
        score: -100,
        confidenceLabel: '较低' as const,
        reasons: ['已被求生者禁用'],
        isBanned: true,
      };
    }

    let score = 20; // 基础出场分
    const reasons: string[] = [];

    // 1. 监管侧 Ban 位匹配（最重要信号）
    for (const pref of hunter.preferredBans) {
      if (bannedSurvivorSet.has(pref.survivorId)) {
        const survName = survivorMap.get(pref.survivorId)?.name ?? pref.survivorId;
        score += pref.weight;
        reasons.push(`监管禁用${survName}（+${pref.weight}）：${pref.reason}`);
      }
    }

    // 2. 地图适配加减分
    if (hunter.bestMaps.includes(params.mapId)) {
      score += 18;
      reasons.push(`适配当前地图「${mapObj?.shortName ?? params.mapId}」（+18）`);
    } else if (hunter.weakMaps.includes(params.mapId)) {
      score -= 12;
      reasons.push(`当前地图「${mapObj?.shortName ?? params.mapId}」相对劣势（-12）`);
    }

    // 3. 殿堂级环境：若无任何 Ban 录入，提示当前为地图倾向排序
    if (params.bannedSurvivorIds.length === 0 && reasons.length === 0) {
      reasons.push('暂未录入监管禁用位，当前按基础热度排序');
    } else if (params.legendary && params.bannedSurvivorIds.length > 0 && reasons.every((r) => !r.startsWith('监管禁用'))) {
      reasons.push('与已禁求生者无明显强偏好关联');
    }

    const clampedScore = Math.max(0, Math.min(100, score));

    let confidenceLabel: HunterPrediction['confidenceLabel'] = '较低';
    if (clampedScore >= 70) {
      confidenceLabel = '高概率';
    } else if (clampedScore >= 50) {
      confidenceLabel = '较可能';
    } else if (clampedScore >= 32) {
      confidenceLabel = '可能';
    }

    return {
      hunter,
      score: clampedScore,
      confidenceLabel,
      reasons,
      isBanned: false,
    };
  });

  // 未禁用角色按分数降序排在前面，已禁用排在最后
  return predictions.sort((a, b) => {
    if (a.isBanned !== b.isBanned) return a.isBanned ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.hunter.name.localeCompare(b.hunter.name, 'zh-CN');
  });
}

/**
 * 校验外部导入或手改的 JSON 配置文件
 */
export function validateGameConfig(raw: unknown): {
  valid: boolean;
  config?: GameConfig;
  errors: string[];
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['配置文件根节点必须是一个 JSON 对象。'] };
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.traits) || obj.traits.length === 0) {
    errors.push('traits 必须为非空数组（辅助特质配置）。');
  } else {
    obj.traits.forEach((t, idx) => {
      const item = t as Record<string, unknown>;
      if (!item?.id || !item?.name || typeof item.cooldown !== 'number' || item.cooldown < 0) {
        errors.push(`traits[${idx}] 缺少有效的 id、name 或非负 cooldown 秒数。`);
      }
    });
  }

  if (!Array.isArray(obj.hunters) || obj.hunters.length === 0) {
    errors.push('hunters 必须为非空数组（监管者角色配置）。');
  } else {
    obj.hunters.forEach((h, idx) => {
      const item = h as Record<string, unknown>;
      if (!item?.id || !item?.name || !Array.isArray(item.skills)) {
        errors.push(`hunters[${idx}] 缺少有效的 id、name 或 skills 数组。`);
      }
    });
  }

  if (!Array.isArray(obj.survivors) || obj.survivors.length === 0) {
    errors.push('survivors 必须为非空数组（求生者角色配置）。');
  }

  if (!Array.isArray(obj.maps) || obj.maps.length === 0) {
    errors.push('maps 必须为非空数组（地图及刷点模板配置）。');
  } else {
    obj.maps.forEach((m, idx) => {
      const item = m as Record<string, unknown>;
      if (
        !item?.id ||
        !item?.name ||
        !Array.isArray(item.cipherPoints) ||
        !Array.isArray(item.cipherPresets)
      ) {
        errors.push(`maps[${idx}] 缺少有效的 id、name、cipherPoints 或 cipherPresets 数组。`);
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    config: raw as GameConfig,
    errors: [],
  };
}
