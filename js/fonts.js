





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
        } catch (e) {  }
      }
      if (status.title || status.body) status.via = 'tt.loadFont';
    }
  } catch (e) {  }
  loaded = status;
  return loaded;
}

export function fontStack(kind = 'body') {
  const st = ensureFonts();
  const k = kind === 'title' ? 'title' : 'body';
  const sys = k === 'title' ? SYSTEM_TITLE : SYSTEM_BODY;
  const loadedFam = st.families[k];
  const head = `${loadedFam ? `'${loadedFam}', ` : ''}'${FONT_FAMILY_NAMES[k]}'`;
  
  const fallbackBody = k === 'title' ? `, '${FONT_FAMILY_NAMES.body}'` : '';
  return `${head}${fallbackBody}, ${sys}`;
}

export function fontLoadStatus() {
  return ensureFonts();
}
