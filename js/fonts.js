// P20-10 字体栈与平台加载入口。
// 两个可商用中文家族（SIL OFL 1.1，文件在 assets/fonts/，子集与缺字清单见 fonts.manifest.json）：
//   标题 NuChao Serif（Noto Serif CJK SC Bold 子集）
//   正文 NuChao Sans（Noto Sans CJK SC Regular 子集，覆盖游戏全部抽取字符）
// 浏览器预览通过 preview.html 的 @font-face 加载；小游戏端若提供 tt.loadFont 则加载，
// 失败/不支持时无缝回退到系统字体栈（不出现方框，不影响任何逻辑）。
export const P20_FONT_FILES = Object.freeze({
  title: 'assets/fonts/nuchao-serif-title.woff2',
  body: 'assets/fonts/nuchao-sans-body.woff2',
});

export const FONT_FAMILY_NAMES = Object.freeze({
  title: 'NuChao Serif',
  body: 'NuChao Sans',
});

const SYSTEM_TITLE = "'Noto Serif CJK SC', 'Songti SC', 'STSong', 'Times New Roman', serif";
const SYSTEM_BODY = "'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif";

let loaded = null;

// 可重复调用；只在平台提供 tt.loadFont 时真正尝试，所有异常静默降级。
export function ensureFonts() {
  if (loaded) return loaded;
  const status = { title: false, body: false, via: 'none', families: {} };
  try {
    if (typeof tt !== 'undefined' && typeof tt.loadFont === 'function') {
      for (const kind of ['title', 'body']) {
        try {
          const fam = tt.loadFont(P20_FONT_FILES[kind]);
          if (fam && typeof fam === 'string') {
            status[kind] = true;
            status.families[kind] = fam;
          }
        } catch (e) { /* 平台不支持该格式/路径时走系统回退 */ }
      }
      if (status.title || status.body) status.via = 'tt.loadFont';
    }
  } catch (e) { /* 无平台环境 */ }
  loaded = status;
  return loaded;
}

export function fontStack(kind = 'body') {
  const st = ensureFonts();
  const k = kind === 'title' ? 'title' : 'body';
  const sys = k === 'title' ? SYSTEM_TITLE : SYSTEM_BODY;
  const loadedFam = st.families[k];
  const head = `${loadedFam ? `'${loadedFam}', ` : ''}'${FONT_FAMILY_NAMES[k]}'`;
  // 标题子集只覆盖高频字；生僻标题字回退到正文子集（仍有字形，不出现方框）
  const fallbackBody = k === 'title' ? `, '${FONT_FAMILY_NAMES.body}'` : '';
  return `${head}${fallbackBody}, ${sys}`;
}

export function fontLoadStatus() {
  return ensureFonts();
}
