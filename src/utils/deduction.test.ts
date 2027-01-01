import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GAME_CONFIG } from '../config/defaultGameConfig';
import {
  deduceCipherSpawns,
  formatMatchTime,
  predictHuntersFromBans,
  validateGameConfig,
} from './deduction';

test('formatMatchTime formats seconds to MM:SS cleanly', () => {
  assert.equal(formatMatchTime(0), '00:00');
  assert.equal(formatMatchTime(65), '01:05');
  assert.equal(formatMatchTime(150), '02:30');
  assert.equal(formatMatchTime(-10), '00:00');
});

test('deduceCipherSpawns locks single template when unique points are marked', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;
  // 模板 A: ['af_1', 'af_3', 'af_4', 'af_5', 'af_7', 'af_9', 'af_11']
  // 模板 C 也有 af_1, af_4, af_7, af_9, af_11，但没有 af_5（小木屋）
  const result = deduceCipherSpawns(arms, {
    af_4: 'present',
    af_5: 'present',
    af_9: 'present',
  });

  assert.equal(result.status, 'locked');
  assert.equal(result.matchingPresets.length, 1);
  assert.equal(result.matchingPresets[0].id, 'af_t1');
  assert.equal(result.pointProbabilities.af_1, 100);
  assert.equal(result.pointProbabilities.af_2, 0);
  assert.equal(result.pointProbabilities.af_10, 0);
  assert.equal(result.confirmedSpawnIds.length, 7);
});

test('deduceCipherSpawns detects conflict when contradictory points are marked', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;
  const result = deduceCipherSpawns(arms, {
    af_1: 'absent',
    af_2: 'absent',
    af_3: 'absent',
    af_4: 'absent',
  });

  assert.equal(result.status, 'conflict');
  assert.equal(result.matchingPresets.length, 0);
});

test('deduceCipherSpawns counts decoded ciphers as confirmed spawns', () => {
  const lakeside = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'lakeside')!;
  const result = deduceCipherSpawns(lakeside, {
    lk_1: 'decoded',
    lk_4: 'present',
  });

  assert.equal(result.decodedCount, 1);
  assert.equal(result.presentCount, 1);
  assert.ok(result.matchingPresets.every((p) => p.activePointIds.includes('lk_1') && p.activePointIds.includes('lk_4')));
});

test('predictHuntersFromBans boosts hunters matching banned survivors and excludes banned hunters', () => {
  const preds = predictHuntersFromBans(DEFAULT_GAME_CONFIG, {
    bannedHunterIds: ['opera_singer'],
    bannedSurvivorIds: ['seer', 'priestess'],
    mapId: 'lakeside',
    legendary: true,
  });

  const opera = preds.find((p) => p.hunter.id === 'opera_singer')!;
  assert.equal(opera.isBanned, true);
  assert.equal(preds[preds.length - 1].hunter.id, 'opera_singer');

  // 梦之女巫 / 时空之影 / 红夫人 对先知与祭司及湖景村权重很高，应排在前列
  const topIds = preds.slice(0, 3).map((p) => p.hunter.id);
  assert.ok(topIds.includes('dream_witch') || topIds.includes('ivy') || topIds.includes('bloody_queen'));
  assert.ok(preds[0].reasons.some((r) => r.includes('先知') || r.includes('祭司')));
});

test('validateGameConfig accepts default config and rejects invalid JSON payloads', () => {
  const ok = validateGameConfig(DEFAULT_GAME_CONFIG);
  assert.equal(ok.valid, true);
  assert.equal(ok.errors.length, 0);

  const bad = validateGameConfig({ traits: [] });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length > 0);
});

test('deduceCipherSpawns treats legacy cipher state as spawned', () => {
  const lakeside = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'lakeside')!;
  const result = deduceCipherSpawns(lakeside, {
    lk_1: 'legacy',
    lk_4: 'decoded',
  });

  assert.equal(result.presentCount, 1);
  assert.equal(result.decodedCount, 1);
  assert.ok(
    result.matchingPresets.every(
      (p) => p.activePointIds.includes('lk_1') && p.activePointIds.includes('lk_4')
    )
  );
});

