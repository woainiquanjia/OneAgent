const fs = require('fs');
const dir = 'D:/aigant-userdata/evopanel/web-update/assets';
const distDir = 'D:/aigant/evopanel/dist/assets';

function inspect(name, full) {
  const t = fs.readFileSync(full, 'utf8');
  const checks = {
    has650: t.includes('650'),
    hasStrict: /strict/.test(t),
    hasFontStage: t.includes('\u5b57\u4f53\u52a0\u8f7d'),
    hasSkillStage: t.includes('\u6280\u80fd\u52a0\u8f7d'),
    hasPluginStage: t.includes('\u63d2\u4ef6\u52a0\u8f7d'),
    hasSurfaceStage: t.includes('\u5f53\u524d\u9875\u9762'),
    hasImagesStage: t.includes('\u754c\u9762\u56fe\u7247'),
    hasStartupStageMark: t.includes('startup stage'),
    hasLoadPlugin: t.includes('loadPluginCatalog'),
    hasLoadSkill: t.includes('loadSkillCatalog'),
    len: t.length,
  };
  console.log('--- ' + name + ' ---');
  for (const [k, v] of Object.entries(checks)) console.log('  ' + k + ': ' + v);
}

// web-update 当前线上版本（index.html 引用链）
inspect('web-update CpbLaMh2 (current on-air)', dir + '/first-surface-ready-CpbLaMh2.js');
// dist 最新
const dname = fs.readdirSync(distDir).find(f => f.startsWith('first-surface-ready'));
inspect('dist ' + dname, distDir + '/' + dname);
// web-update 里所有 first-surface 版本清单
const all = fs.readdirSync(dir).filter(f => f.startsWith('first-surface-ready'));
console.log('\n=== web-update 所有 first-surface chunk ===');
for (const f of all.sort()) {
  const st = fs.statSync(dir + '/' + f);
  console.log('  ' + f + '  mtime=' + st.mtime.toLocaleString('zh-CN', { hour12: false }) + '  len=' + fs.readFileSync(dir + '/' + f, 'utf8').length);
}
