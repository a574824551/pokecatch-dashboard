// 北京时间的整点预报。仅包含自然天气和章节团战，不读取账号、捕获进度或游走状态。
// 公开排期参数 https://github.com/EEEEEEEEdison/pokecatch-online-guide/tree/main/docs/.vitepress
// 自然天气权重 https://github.com/ZGRay00/Catch/blob/main/pokecatch-helper/data/weather.json
function schedule(nowMs = Date.now(), hours = 48) {
  const hour = 3600000;
  const first = Math.floor(nowMs / hour);
  const count = Math.floor(hours);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(count) || count <= 0) return [];

  // v0.6.35。各石种独立判定，雨天和雪天团战还可由当地自然天气触发。
  const raids = [
    ['pidgeotite',    '大比鸟',   '关都 01', '狂风 · 1、2 号道路'],
    ['slowbronite',   '呆壳兽',   '关都 05', '下雨 · 12–13 号道路', 4, 'rain'],
    ['gyaradosite',   '暴鲤龙',   '城都 07', '雷暴 · 愤怒之湖'],
    ['manectite',     '雷电兽',   '丰缘 03', '雷暴 · 110 号道路'],
    ['altarianite',   '七夕青鸟', '丰缘 05', '狂风 · 114 号道路'],
    ['absolite',      '阿勃梭鲁', '丰缘 07', '雷暴 · 120 号道路'],
    ['glalitite',     '冰鬼护',   '丰缘 08', '下雪 · 送神山山顶', 38, 'snow'],
    ['sharpedonite',  '巨牙鲨',   '丰缘 09', '下雨 · 124 号道路', 39, 'rain'],
    ['abomasite',     '暴雪王',   '神奥 08', '暴风雪 · 216、217 号道路'],
    ['lucarionite',   '路卡利欧', '卡洛斯 06', '精练之塔 · 缺异色石时出现，胜利必掉']
  ];

  // 全局章节编号从 0 起算。按游戏顺序保存权重，夜间排除大晴天。
  const climates = {
    0:  { rain: 7, storm: 1.5 },
    1:  { rain: 7, snow: 1, storm: 2 },
    4:  { rain: 8, storm: 2 },
    7:  { rain: 10, storm: 2.5 },
    31: { rain: 8, sun: 8, storm: 2 },
    34: { rain: 4, sun: 7, storm: 1.5, ash: 4 },
    36: { sand: 6, sun: 7, rain: 1, storm: 0.5 },
    38: { rain: 8, sun: 5, storm: 2, fog: 3, snow: 1 },
    39: { rain: 6, sun: 5, storm: 1.5 },
    69: { sand: 9, sun: 2 }
  };

  // 游戏日历的确定性取样，输入只含 ASCII 字符。
  function roll(label) {
    let state = 2166136261;
    for (let i = 0; i < label.length; i++) {
      state = Math.imul(16777619, state ^ label.charCodeAt(i));
    }
    state ^= state >>> 16;
    state = Math.imul(2246822507, state);
    state ^= state >>> 13;
    state = Math.imul(3266489909, state);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  }

  // 连续命中只在第 1、3、5… 小时生效。向前检查，不在午夜或查询起点重置。
  function active(prefix, slot, chance, lookback) {
    let on = false;
    for (let past = slot; past > slot - lookback; past--) {
      if (roll(prefix + '|' + past) >= chance) break;
      on = !on;
    }
    return on;
  }

  function sky(chapter, slot, night) {
    const label = 'ch' + chapter;
    if (!active(label, slot, 0.54, 64)) return 'clear';
    const choices = Object.entries(climates[chapter]).filter(([key]) => !night || key !== 'sun');
    const total = choices.reduce((sum, [, weight]) => sum + weight, 0);
    const target = roll(slot + '|' + label) * total;
    let edge = 0;
    for (const [key, weight] of choices) {
      edge += weight;
      if (target <= edge) return key;
    }
    return 'clear';
  }

  const events = [];
  for (let index = 0; index < count; index++) {
    const slot = first + index;
    const time = slot * hour;
    const localHour = new Date(time + 8 * hour).getUTCHours();
    const night = localHour < 8 || localHour >= 20;
    const activeRaids = new Set();
    for (const [key, name, route, condition, chapter, weather] of raids) {
      if (active('mraid:' + key, slot, 0.075, 16) ||
          weather && sky(chapter, slot, night) === weather) {
        activeRaids.add(key);
        events.push({ time, key, name, route, condition, type: '团战' });
      }
    }

    function watch(chapter, weather, key, name, route, condition) {
      const climate = sky(chapter, slot, night);
      // 金球大桥属于湖泊，关都 02 的山地降雪在这条路上转成降雨。
      const local = chapter === 1 && climate === 'snow' ? 'rain' : climate;
      if (local === weather) {
        events.push({ time, key, name, route, condition, type: '天气' });
      }
    }
    watch(34, 'sun', 'cameruptite', '喷火驼', '丰缘 04', '大晴天 · 带喷火驼到 112 号道路');
    // 团战在所在地点覆盖自然天气。
    if (!activeRaids.has('glalitite')) {
      watch(38, 'fog', 'medichamite', '恰雷姆', '丰缘 08', '浓雾 · 带恰雷姆到送神山山顶');
    }
    watch(69, 'sun', '', '燃烧虫', '合众 04', '大晴天 · 荒野名胜区领蛋，完成后可遇本体');
    if (night) {
      watch(1, 'rain', 'blastoisinite', '水箭龟', '关都 02', '夜雨 · 金球大桥，兼刷喷火龙 X/Y');
    } else {
      if (!activeRaids.has('pidgeotite')) {
        watch(0, 'rain', 'blastoisinite', '水箭龟', '关都 01', '白天下雨 · 1 号道路，兼刷妙蛙花和大针蜂');
      }
      watch(7, 'rain', 'blastoisinite', '水箭龟', '关都 08', '白天下雨 · 1 号道路，兼刷妙蛙花和大针蜂');
    }
    watch(31, 'rain', 'swampertite', '巨沼怪', '丰缘 01',
      night ? '夜雨 · 104 号道路，兼刷火焰鸡' : '白天下雨 · 104 号道路，兼刷蜥蜴王');
    watch(36, 'rain', 'swampertite', '巨沼怪', '丰缘 06', '下雨 · 104 号道路，刷水跃鱼一家');
  }
  return events;
}
