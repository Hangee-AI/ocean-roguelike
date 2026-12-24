

// P24-NIGHT 长夜灯下字体系统（三层）：
//   title  → 霞鹜文楷 Medium（LXGW WenKai，SIL OFL 1.1）  大标题 / 竖排题字
//   body   → MiSans Regular（小米 MiSans，免费商用许可）  界面正文 / 微标签
//   num    → Cinzel SemiBold（SIL OFL 1.1）               数字 / 拉丁大字
// 许可文本：assets/art/licenses/（随包分发）。MiSans 许可要求软件内注明使用了 MiSans 字体，
// 相关落点：设置 → 关于 / 法务文档「字体与许可」。
export const P20_FONT_FILES = Object.freeze({
  title: 'assets/fonts/night-wenkai-title.woff2',
  body: 'assets/fonts/night-misans-body.woff2',
  num: 'assets/fonts/night-cinzel-numerals.woff2',
});

export const FONT_FAMILY_NAMES = Object.freeze({
  title: 'Night WenKai',
  body: 'Night MiSans',
  num: 'Night Cinzel',
});

const SYSTEM_TITLE = "'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', 'Songti SC', serif";
const SYSTEM_BODY = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Noto Sans SC', sans-serif";
const SYSTEM_NUM = "'Cinzel', 'Times New Roman', Georgia, serif";

let loaded = null;


export function ensureFonts() {
  if (loaded) return loaded;
  const status = { title: false, body: false, num: false, via: 'none', families: {} };
  try {
    if (typeof tt !== 'undefined' && typeof tt.loadFont === 'function') {
      for (const kind of ['title', 'body', 'num']) {
        try {
          const fam = tt.loadFont(P20_FONT_FILES[kind]);
          if (fam && typeof fam === 'string') {
            status[kind] = true;
            status.families[kind] = fam;
          }
        } catch (e) {  }
      }
      if (status.title || status.body || status.num) status.via = 'tt.loadFont';
    }
  } catch (e) {  }
  loaded = status;
  return loaded;
}

export function fontStack(kind = 'body') {
  const st = ensureFonts();
  const k = kind === 'title' ? 'title' : (kind === 'num' ? 'num' : 'body');
  const sys = k === 'title' ? SYSTEM_TITLE : (k === 'num' ? SYSTEM_NUM : SYSTEM_BODY);
  const loadedFam = st.families[k];
  const head = `${loadedFam ? `'${loadedFam}', ` : ''}'${FONT_FAMILY_NAMES[k]}'`;
  if (k === 'num') return `${head}, '${FONT_FAMILY_NAMES.body}', ${sys}`;
  const fallbackBody = k === 'title' ? `, '${FONT_FAMILY_NAMES.body}'` : '';
  return `${head}${fallbackBody}, ${sys}`;
}

export function fontLoadStatus() {
  return ensureFonts();
}
