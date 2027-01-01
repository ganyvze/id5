import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GAME_CONFIG } from '../config/defaultGameConfig';
import { extractDurationSeconds, parseVoiceCommand, parseVoiceCommands } from './voiceParser';

test('extractDurationSeconds parses Chinese and Arabic durations accurately', () => {
  assert.equal(extractDurationSeconds('一分钟后提醒我闪现'), 60);
  assert.equal(extractDurationSeconds('两分钟后检查电机'), 120);
  assert.equal(extractDurationSeconds('半分钟后提醒'), 30);
  assert.equal(extractDurationSeconds('90秒后提醒我传送'), 90);
  assert.equal(extractDurationSeconds('1.5分钟后'), 90);
  assert.equal(extractDurationSeconds('闪现用了'), null);
});

test('parseVoiceCommand handles trait cooldown and relative +1 minute reminder', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;

  const blinkUsed = parseVoiceCommand('闪现用了', DEFAULT_GAME_CONFIG, arms, null);
  assert.equal(blinkUsed.type, 'trigger_trait');
  if (blinkUsed.type === 'trigger_trait') {
    assert.equal(blinkUsed.traitId, 'blink');
    assert.equal(blinkUsed.customSeconds, undefined);
  }

  const blinkReminder = parseVoiceCommand('一分钟后提醒我闪现', DEFAULT_GAME_CONFIG, arms, null);
  assert.equal(blinkReminder.type, 'trigger_trait');
  if (blinkReminder.type === 'trigger_trait') {
    assert.equal(blinkReminder.traitId, 'blink');
    assert.equal(blinkReminder.customSeconds, 60);
  }

  const generic = parseVoiceCommand('60秒后提醒我看门', DEFAULT_GAME_CONFIG, arms, null);
  assert.equal(generic.type, 'add_reminder');
  if (generic.type === 'add_reminder') {
    assert.equal(generic.seconds, 60);
  }
});

test('parseVoiceCommand handles character skills, prioritizing locked hunter', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;
  const mirror = parseVoiceCommand('放水镜', DEFAULT_GAME_CONFIG, arms, 'bloody_queen');
  assert.equal(mirror.type, 'trigger_skill');
  if (mirror.type === 'trigger_skill') {
    assert.equal(mirror.ownerName, '红夫人');
    assert.equal(mirror.skillName, '水镜');
    assert.equal(mirror.cooldown, 15);
  }
});

test('parseVoiceCommand handles cipher spawn marking by name and number', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;

  const present = parseVoiceCommand('大房有电机', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(present, {
    type: 'mark_cipher',
    pointId: 'af_1',
    pointName: '大房内',
    state: 'present',
  });

  const absent = parseVoiceCommand('小木屋没电机', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(absent, {
    type: 'mark_cipher',
    pointId: 'af_5',
    pointName: '小木屋',
    state: 'absent',
  });

  const doneByNum = parseVoiceCommand('4号修了', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(doneByNum, {
    type: 'mark_cipher',
    pointId: 'af_4',
    pointName: '中场',
    state: 'decoded',
  });
});

test('parseVoiceCommand handles ban commands, hunter lock, and match controls', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;

  const banSurv = parseVoiceCommand('ban 先知', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(banSurv, {
    type: 'ban_survivor',
    survivorId: 'seer',
    name: '先知',
  });

  const banHunter = parseVoiceCommand('禁用歌剧演员', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(banHunter, {
    type: 'ban_hunter',
    hunterId: 'opera_singer',
    name: '歌剧演员',
  });

  const lock = parseVoiceCommand('对面是红夫人', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(lock, {
    type: 'lock_hunter',
    hunterId: 'bloody_queen',
    name: '红夫人',
  });

  const start = parseVoiceCommand('开始对局', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(start, { type: 'match_control', action: 'start' });
});

test('parseVoiceCommand supports prefix-free bans, homophone fixes, and legacy cipher marks', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;

  const bareSurv = parseVoiceCommand('际司', DEFAULT_GAME_CONFIG, arms, null, { preferBan: true });
  assert.deepEqual(bareSurv, {
    type: 'ban_survivor',
    survivorId: 'priestess',
    name: '祭司',
  });

  const bareHunter = parseVoiceCommand('红夫仁', DEFAULT_GAME_CONFIG, arms, null, { preferBan: true });
  assert.deepEqual(bareHunter, {
    type: 'ban_hunter',
    hunterId: 'bloody_queen',
    name: '红夫人',
  });

  const typoTrait = parseVoiceCommand('闪线用了', DEFAULT_GAME_CONFIG, arms, null);
  assert.equal(typoTrait.type, 'trigger_trait');
  if (typoTrait.type === 'trigger_trait') {
    assert.equal(typoTrait.traitId, 'blink');
  }

  const legacyMark = parseVoiceCommand('大房一产', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(legacyMark, {
    type: 'mark_cipher',
    pointId: 'af_1',
    pointName: '大房内',
    state: 'legacy',
  });

  const openMark = parseVoiceCommand('4号修开', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(openMark, {
    type: 'mark_cipher',
    pointId: 'af_4',
    pointName: '中场',
    state: 'decoded',
  });

  const emptyMark = parseVoiceCommand('小木屋空的', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(emptyMark, {
    type: 'mark_cipher',
    pointId: 'af_5',
    pointName: '小木屋',
    state: 'absent',
  });

  const halfMark = parseVoiceCommand('中场残机', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(halfMark, {
    type: 'mark_cipher',
    pointId: 'af_4',
    pointName: '中场',
    state: 'legacy',
  });
});

test('parseVoiceCommands extracts multiple continuous ban characters in order with typo fixes and dedupe', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;

  const noPunct = parseVoiceCommands('先知祭司歌剧演员', DEFAULT_GAME_CONFIG, arms, null, {
    preferBan: true,
  });
  assert.deepEqual(noPunct, [
    { type: 'ban_survivor', survivorId: 'seer', name: '先知' },
    { type: 'ban_survivor', survivorId: 'priestess', name: '祭司' },
    { type: 'ban_hunter', hunterId: 'opera_singer', name: '歌剧演员' },
  ]);

  const withTypos = parseVoiceCommands('际司，还有红夫仁和鲜知，先知', DEFAULT_GAME_CONFIG, arms, null, {
    preferBan: true,
  });
  assert.deepEqual(withTypos, [
    { type: 'ban_survivor', survivorId: 'priestess', name: '祭司' },
    { type: 'ban_hunter', hunterId: 'bloody_queen', name: '红夫人' },
    { type: 'ban_survivor', survivorId: 'seer', name: '先知' },
  ]);

  const chainedMatchBan = parseVoiceCommands('禁先知还有祭司', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(chainedMatchBan, [
    { type: 'ban_survivor', survivorId: 'seer', name: '先知' },
    { type: 'ban_survivor', survivorId: 'priestess', name: '祭司' },
  ]);
});

test('parseVoiceCommands extracts multiple continuous match commands with and without punctuation', () => {
  const arms = DEFAULT_GAME_CONFIG.maps.find((m) => m.id === 'arms_factory')!;

  const withConnectors = parseVoiceCommands(
    '大房有电机，小木屋没电机，然后4号修开了，闪现用了',
    DEFAULT_GAME_CONFIG,
    arms,
    null
  );
  assert.deepEqual(withConnectors, [
    { type: 'mark_cipher', pointId: 'af_1', pointName: '大房内', state: 'present' },
    { type: 'mark_cipher', pointId: 'af_5', pointName: '小木屋', state: 'absent' },
    { type: 'mark_cipher', pointId: 'af_4', pointName: '中场', state: 'decoded' },
    { type: 'trigger_trait', traitId: 'blink', customSeconds: undefined, label: '闪现' },
  ]);

  const noPunct = parseVoiceCommands(
    '大房有电机小木屋没电机4号修了闪现用了',
    DEFAULT_GAME_CONFIG,
    arms,
    null
  );
  assert.deepEqual(noPunct, [
    { type: 'mark_cipher', pointId: 'af_1', pointName: '大房内', state: 'present' },
    { type: 'mark_cipher', pointId: 'af_5', pointName: '小木屋', state: 'absent' },
    { type: 'mark_cipher', pointId: 'af_4', pointName: '中场', state: 'decoded' },
    { type: 'trigger_trait', traitId: 'blink', customSeconds: undefined, label: '闪现' },
  ]);

  const sharedIntent = parseVoiceCommands('大房和小木屋都有电机', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(sharedIntent, [
    { type: 'mark_cipher', pointId: 'af_1', pointName: '大房内', state: 'present' },
    { type: 'mark_cipher', pointId: 'af_5', pointName: '小木屋', state: 'present' },
  ]);

  const overlapPoints = parseVoiceCommands('大房后有电机大房没电机', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(overlapPoints, [
    { type: 'mark_cipher', pointId: 'af_2', pointName: '大房后', state: 'present' },
    { type: 'mark_cipher', pointId: 'af_1', pointName: '大房内', state: 'absent' },
  ]);

  const traitAndSkill = parseVoiceCommands('闪现用了，放水镜', DEFAULT_GAME_CONFIG, arms, 'bloody_queen');
  assert.deepEqual(traitAndSkill, [
    { type: 'trigger_trait', traitId: 'blink', customSeconds: undefined, label: '闪现' },
    {
      type: 'trigger_skill',
      ownerName: '红夫人',
      skillId: 'mirror',
      skillName: '水镜',
      cooldown: 15,
      alertBefore: DEFAULT_GAME_CONFIG.defaultAlertBeforeSeconds,
    },
  ]);

  const crossSegmentShared = parseVoiceCommands('大房、小木屋都有电机', DEFAULT_GAME_CONFIG, arms, null);
  assert.deepEqual(crossSegmentShared, [
    { type: 'mark_cipher', pointId: 'af_1', pointName: '大房内', state: 'present' },
    { type: 'mark_cipher', pointId: 'af_5', pointName: '小木屋', state: 'present' },
  ]);
});
