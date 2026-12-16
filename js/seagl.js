// 水面渲染：按 three.js 海洋参考实现（shaders.ts / foam.ts）做俯视移植
//   参考要点：三档法线叠加、Beer-Lambert 吸收、菲涅尔 + 天光反射、GGX 太阳高光、
//            浪峰背光透光、岸线泡沫 + 浪峰泡沫 + 船尾 V 形尾流、距离雾
// 工程约束（本环境实测）：
//   1) 每个 draw 只用一个纹理单元（多单元在模拟器上会串采样）
//   2) 任何 putImageData / texImage2D / 2D canvas→canvas drawImage 每帧调用 → 帧率崩到 1-3fps
//   3) 因此拆成两个 pass，每个 pass 一张纹理；吸收用 GL alpha 混合实现，不用 canvas alpha
import { CONFIG } from './config.js';
import { biomeArt, hexA } from './artstyle.js';

function _hexRgb(hex) {
  const h = String(hex || '#000000').replace('#', '');
  return [
    (parseInt(h.slice(0, 2), 16) || 0) / 255,
    (parseInt(h.slice(2, 4), 16) || 0) / 255,
    (parseInt(h.slice(4, 6), 16) || 0) / 255,
  ];
}

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_cam;
uniform vec2 u_view;
uniform vec2 u_world;
uniform vec2 u_eye;          // 相机中心（世界坐标，俯视所以是 xz）
uniform float u_time;
uniform float u_pass;        // 0=海底 1=水面

uniform sampler2D u_seabed;  // 海床颜色
uniform sampler2D u_water;   // R,G=坡度 B=泡沫丝 A=破碎遮罩

uniform vec4 u_waves[3];     // kx, ky, tw, amp
uniform float u_ampSum;
uniform float u_steep;
uniform float u_surge;       // 浪档倍率（平静 1 → 风暴 2.1，§6.2）
uniform float u_low;         // 低端机降级：少一层法线采样（路线图 §4）
uniform float u_gust;        // 阵风强度 0..1（风向缓摆 + 周期阵风）
uniform vec2 u_wind;         // 风向单位向量

uniform vec3 u_sun;
uniform vec3 u_sunColor;
uniform vec3 u_waterColor;
uniform vec3 u_skyTop;
uniform vec3 u_skyHorizon;
uniform vec3 u_fogColor;
uniform float u_daylight;
uniform float u_rough;
uniform float u_thick;
uniform float u_refract;
uniform float u_fogK;
uniform vec3 u_absorb;
uniform vec3 u_foamColor;
uniform vec3 u_biomeColor;   // 群系水色（礁盘青绿 / 海峡冷蓝 / 墓场墨绿 / 深渊墨蓝）
uniform float u_biomeK;
uniform float u_style;       // 地图水体风格：0 礁湖 1 冰海 2 渔村 3 墓场 4 裂谷
uniform float u_fx;          // 画质档位：0 低 / 1 中 / 2 高
uniform vec2 u_center;
uniform float u_innerR;
uniform float u_midR;
uniform vec3 u_boat;         // x, z(即 y), 朝向
uniform float u_boatSpeed;
uniform float u_exposure;

float calcDepth(vec2 p) {
  float d = length(p - u_center);
  if (d <= u_innerR) return 0.80 + 0.20 * (1.0 - d / max(1.0, u_innerR));
  float t = clamp((d - u_innerR) / max(1.0, u_midR - u_innerR), 0.0, 1.0);
  float k = 1.0 - t;
  return 0.80 * k * (0.55 + 0.45 * k);
}

// 参考实现 foamCoverage：丝状结构 × 破碎/岸线/尾流
float foamMask(float filaments, float detail, float breaking, float shore, float wake) {
  float pattern = filaments * mix(0.85, 1.0, detail);
  float fresh = smoothstep(0.55, 0.95, breaking);
  float residue = smoothstep(0.45, 0.9, breaking) * 0.45;
  float crest = (fresh * 0.30 + residue * 0.40) * pattern;
  return clamp(crest + (shore + wake) * 0.5 * pattern, 0.0, 0.78);
}

// 区域地貌（用户要求：海沟 / 礁盘 / 黑水 的水色差异）
// 用两个正弦场做斑块，避免 atan 与额外纹理采样
// 返回 vec2(礁盘权重, 海沟权重)
vec2 calcZones(vec2 p, float depth) {
  // 两组正弦叠加：单频会在屏幕上留下一条明显的垂直亮带
  float n = sin(p.x * 0.0072 + p.y * 0.0058 + 1.3) * 0.72
          + sin(p.x * 0.0121 - p.y * 0.0094 + 4.1) * 0.28;
  float trenchBand = smoothstep(0.28, 0.42, depth) * (1.0 - smoothstep(0.56, 0.66, depth));
  float trench = trenchBand * smoothstep(0.05, 0.50, n);
  float reef = (1.0 - smoothstep(0.12, 0.26, depth)) * smoothstep(0.15, 0.62, -n);
  return vec2(reef, trench);
}

void main() {
  vec2 wp = u_cam + v_uv * u_view;
  float dist = length(wp - u_eye);

  // 大浪（与玩法一致的解析波，提供随船同步的涌浪；u_surge 让浪随节奏变强）
  float hSum = 0.0, gx = 0.0, gy = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 wv = u_waves[i];
    float ph = wp.x * wv.x + wp.y * wv.y + u_time * wv.z;
    hSum += wv.w * u_surge * sin(ph);
    float c = wv.w * u_surge * cos(ph);
    gx += c * wv.x;
    gy += c * wv.y;
  }
  float hN = hSum / u_ampSum;
  // 振幅归一后 hN 通常只在 ±0.25 内，直接当 0..1 用会让明暗与泡沫全部失效
  float hCrest = clamp(hN * 3.2, -1.0, 1.2);
  float hVis = clamp(hCrest, -1.0, 1.15);
  float depth = calcDepth(wp);

  // ── 逐图水体参数：五张图不共用一套水色 / 透明度 / 泡沫 / 高光
  float stLight = 1.0;    // 浅水透光（礁湖/渔村强，冰海/裂谷弱）
  float stAbsorb = 1.0;   // 吸收倍率（越大越看不见底）
  float stFoam = 1.0;
  float stSpec = 1.0;
  float stFog = 1.0;
  vec3 stTint = vec3(0.0);
  if (u_style < 0.5) {          // 珊瑚礁湖：墨青底 + 铜绿浅水
    stTint = vec3(0.045, 0.165, 0.155);
    stAbsorb = 0.72; stFoam = 0.58; stSpec = 0.46; stLight = 1.05;
  } else if (u_style < 1.5) {   // 冰裂海峡：冷钢蓝、高反光、少泡沫
    stTint = vec3(0.10, 0.20, 0.26);
    stAbsorb = 1.02; stFoam = 0.34; stSpec = 0.88; stLight = 0.42;
    stFog = 1.10;
  } else if (u_style < 2.5) {   // 渔村浅滩：暖墨绿浅水
    stTint = vec3(0.085, 0.175, 0.125);
    stAbsorb = 0.86; stFoam = 0.58; stSpec = 0.50; stLight = 0.92;
  } else if (u_style < 3.5) {   // 沉船墓场：墨绿浑水、低能见度
    stTint = vec3(0.055, 0.105, 0.075);
    stAbsorb = 1.28; stFoam = 0.30; stSpec = 0.22; stLight = 0.30;
    stFog = 1.55;
  } else {                      // 深渊裂谷：近黑墨蓝 + 沟缘微光
    stTint = vec3(0.020, 0.045, 0.085);
    stAbsorb = 1.18; stFoam = 0.40; stSpec = 0.42; stLight = 0.34;
    stFog = 1.30;
  }
  // 浅水移动光带：礁湖/渔村的"透底"关键线索（冰海/裂谷几乎不出）
  float shallowK = pow(clamp(1.0 - depth, 0.0, 1.0), 1.5);
  float lightBand = smoothstep(0.45, 0.98,
    (sin(wp.x * 0.020 + wp.y * 0.013 + u_time * 0.75 + hVis * 2.0) * 0.5 + 0.5));
  float dapple = smoothstep(0.18, 0.85, abs(gx) + abs(gy));

  if (u_pass < 0.5) {
    // ── 海底：按波面梯度做折射偏移（参考：distortion = normal.xz * min(thickness*.0015,.025)）
    vec2 refr = u_low > 0.5 ? vec2(0.0) : vec2(gx, gy) * u_refract * (0.30 + (1.0 - depth) * 0.70);
    vec3 sb = texture2D(u_seabed, (wp + refr) / u_world).rgb;
    // 浪峰透光落在海床上（浅水可见）
    sb += vec3(0.02, 0.05, 0.055) * max(0.0, hVis) * (1.0 - depth);
    // 浅滩提亮：俯视下"能看见沙底"是浅海最直接的读图线索（P18-E2：收进墨色海，不做米白底）
    sb *= 1.0 + 0.10 * (1.0 - depth) * (1.0 - depth);
    // 区域地貌：海沟黑淤泥 / 礁盘珊瑚砂（与水面颜色使用同一套 calcZones，保证对得上）
    vec2 zones = calcZones(wp, depth);
    sb = mix(sb, vec3(0.035, 0.050, 0.055), zones.y * 0.85);   // 海沟：黑淤泥
    sb = mix(sb, vec3(0.165, 0.185, 0.145), zones.x * 0.55);   // 礁盘：暗珊瑚砂
    // 浅水透光：移动光带 + 碎光斑（礁湖/渔村的沙底会"动"，冰海/墓场/裂谷几乎无）
    sb += vec3(0.042, 0.066, 0.056) * shallowK * stLight * (lightBand * 0.65 + dapple * 0.35);
    // 冰海海床偏冷灰，墓场偏浑绿，裂谷压到近黑（与水面同一套 u_style，保证对得上）
    if (u_style >= 0.5 && u_style < 1.5) sb = mix(sb, sb * vec3(0.82, 0.94, 1.05) + vec3(0.02, 0.035, 0.05), 0.45);
    if (u_style >= 2.5) sb *= mix(1.0, 0.72, u_style - 2.5);
    gl_FragColor = vec4(sb * u_exposure, 1.0);
  } else {
    // ── 三档法线叠加（俯视尺度：420/150/52 像素一个周期，才有细碎波面）
    vec4 t0 = texture2D(u_water, wp / 420.0 + vec2(u_time * 0.0030, u_time * 0.0020));
    vec4 t1 = texture2D(u_water, wp / 150.0 + vec2(u_time * 0.0060, -u_time * 0.0042));
    vec4 t2 = u_low > 0.5 ? t1 : texture2D(u_water, wp / 52.0 + vec2(-u_time * 0.0100, u_time * 0.0072));
    vec2 slope = (t0.rg * 2.0 - 1.0)
      + (t1.rg * 2.0 - 1.0) * 0.95 * exp(-dist * 0.00045)
      + (t2.rg * 2.0 - 1.0) * 0.75 * exp(-dist * 0.0018);
    slope += vec2(gx, gy) * u_steep;   // 大浪坡度
    slope *= 1.25;                     // 法线更倾斜 → 菲涅尔/高光更出，水面不再平
    vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
    vec3 V = vec3(0.0, 1.0, 0.0);
    float facing = clamp(dot(V, N), 0.0, 1.0);

    // 水深（米）：浅滩也有 6m 水柱，深渊 48m+；海沟额外加深；逐图吸收倍率改变透底程度
    vec2 zones = calcZones(wp, depth);
    float thickness = (6.0 + depth * u_thick + zones.y * 22.0) * stAbsorb;

    // 吸收：参考 exp(-vec3(.29,.065,.045)*thickness)，用标量 alpha 近似
    float absorbA = 1.0 - exp(-0.135 * thickness);

    // 水体散射色：近处偏水色，深处偏深蓝（参考 scatter 的两段 mix）
    vec3 scatter = u_waterColor * (0.08 + u_daylight * 0.55);
    scatter = mix(scatter, u_waterColor * vec3(0.16, 0.26, 0.42) * (0.1 + 0.9 * u_daylight),
                  smoothstep(10.0, 45.0, thickness));
    // 区域水色：海沟墨蓝黑 / 礁盘青绿（浅滩珊瑚水）
    scatter = mix(scatter, vec3(0.010, 0.030, 0.055), zones.y * 0.78);  // 海沟：墨蓝黑（留一点水色，别像黑洞）
    scatter = mix(scatter, vec3(0.038, 0.130, 0.122), zones.x * 0.42); // 礁盘：低饱和青绿珊瑚水
    // 群系基调：整片海域统一色相，保证不同局截图一眼可区分
    scatter = mix(scatter, u_biomeColor * (0.55 + 0.45 * (0.5 + 0.5 * hVis)), u_biomeK);
    // 逐图水色：礁湖青绿通透 / 冰海冷白 / 渔村暖绿 / 墓场浑绿 / 裂谷墨蓝黑
    scatter = mix(scatter, stTint * (0.42 + 0.58 * (0.5 + 0.5 * hVis)), 0.40);

    // 菲涅尔 + 天光反射（参考 fresnel 与 skyReflection 的天空渐变替代）
    float fresnel = (0.0204 + 0.9796 * pow(1.0 - facing, 5.0)) * smoothstep(0.0, 0.18, facing);
    vec3 reflectDir = reflect(-V, N);
    vec3 sky = mix(u_skyHorizon, u_skyTop, smoothstep(-0.06, 0.32, reflectDir.y));
    sky = mix(u_waterColor * (0.08 + 0.2 * u_daylight), sky, smoothstep(-0.12, 0.12, reflectDir.y));
    // 云影：用低频通道调制天空反射，避免整块渐变死色；冰海压低云影、墓场加重
    float cloudK = smoothstep(0.28, 0.86, t0.b);
    // 云影对比压小：避免整屏出现大块无层次明暗斑（塑料感来源之一）
    sky *= mix(0.90, 1.06, cloudK);
    if (u_style >= 1.5 && u_style < 2.5) sky *= 0.92 + 0.10 * cloudK;
    if (u_style >= 2.5 && u_style < 3.5) sky *= 0.86;
    float reflWeight = max(fresnel, 0.0);
    vec3 surf = mix(scatter, sky, min(1.0, reflWeight + 0.06 * u_daylight));
    // 菲涅尔轮廓光：只留极薄一层，避免白边把海面刷成塑料膜
    surf += sky * fresnel * 0.06 * u_daylight;

    // 大尺度涌浪明暗：叠加中频纹理，俯视下形成成片的"浪脊/浪谷"而非均匀水面
    float swell = (0.5 + 0.5 * hVis) * 0.72 + t0.b * 0.28;
    surf *= 0.50 + 0.78 * swell;
    // 浪脊亮边 + 浪谷压暗：成对出现，海面才有起伏读感（单加高光只会更平）
    float crestLine = smoothstep(0.30, 1.25, hCrest);
    surf += vec3(0.040, 0.072, 0.068) * crestLine * (0.45 + 0.55 * t0.b) * (0.6 + 0.4 * u_daylight);
    surf *= 1.0 - 0.11 * smoothstep(0.35, 1.10, -hVis);

    // 深海压暗：越深越接近墨蓝黑，浅滩保留青绿（暗黑海洋基调的对比来源）
    surf *= mix(0.38, 1.04, pow(clamp(1.0 - depth, 0.0, 1.0), 1.15));
    // 浅水光带落在水面：与海床光带同步移动，读成"光穿过水柱"（压亮压绿）
    surf += vec3(0.020, 0.046, 0.042) * lightBand * shallowK * stLight * 0.45;
    // 细碎焦散：高频纹理交叉 + 低频明灭，替代整块白色高光贴片
    float causticTex = smoothstep(0.70, 0.96, t2.b) * smoothstep(0.55, 0.92, t1.b);
    float causticPulse = 0.55 + 0.45 * sin(u_time * 1.35 + wp.x * 0.024 + wp.y * 0.019);
    surf += vec3(0.040, 0.070, 0.064) * causticTex * causticPulse * (0.35 + 0.65 * (1.0 - depth)) * stLight;

    // 宽泽太阳光（粗糙度高光，俯视也能看到成片的波面亮区）
    vec3 Hsun = normalize(V + u_sun);
    float gloss = pow(max(dot(N, Hsun), 0.0), 10.0);
    surf += u_sunColor * gloss * 0.055 * u_daylight * stSpec;

    // GGX 太阳高光（参考 distribution/sunF/geometry 三段）
    vec3 H = normalize(V + u_sun);
    float ndh = max(dot(N, H), 0.0);
    float ndl = max(dot(N, u_sun), 0.0);
    float a2 = pow(u_rough, 4.0);
    float distribution = a2 / (3.14159265 * pow(ndh * ndh * (a2 - 1.0) + 1.0, 2.0));
    float sunF = 0.0204 + 0.9796 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float geo = min(1.0, min(2.0 * ndh * facing / max(dot(V, H), 0.001),
                            2.0 * ndh * ndl / max(dot(V, H), 0.001)));
    float spec = min(distribution * sunF * geo / (4.0 * max(facing, 0.08)), 6.0);
    // 高光用细碎纹理打散：否则叠加波会形成一条条"金属线"
    surf += u_sunColor * spec * u_daylight * 0.018 * (0.55 + 0.45 * t2.b) * stSpec;
    // 太阳碎金：浪尖高频闪点（低档减半，避免小屏噪点）
    float sparkle = pow(max(0.0, t2.b - 0.45) * 2.0, 2.6);
    float glitter = sparkle * smoothstep(0.10, 0.72, facing) * u_daylight;
    surf += u_sunColor * glitter * (u_fx > 0.5 ? 0.65 : 0.24) * stSpec;

    // 浪峰背光透光（参考 backlight + crest）
    float backlight = pow(max(dot(V, -u_sun), 0.0), 4.0);
    float crest = max(hVis + 0.15, 0.0);
    surf += vec3(0.005, 0.068, 0.058) * backlight * crest * u_daylight * (1.0 - facing);

    // 泡沫：岸线（深度过渡带）+ 浪峰破碎 + 船尾 V 形尾流
    // 风纹：沿风向拉伸采样，得到成片顺风的白色流线（与浪向一致，不是随机噪点）
    vec2 wd = normalize(u_wind + vec2(0.0001));
    vec2 wpp = vec2(-wd.y, wd.x);
    vec2 fuv = vec2(dot(wp, wd) / 230.0 - u_time * 0.018,
                    dot(wp, wpp) / 88.0 + u_time * 0.0035);
    float windStreak = texture2D(u_water, fuv).b;
    float filaments = (t1.b * 0.40 + t2.b * 0.42 + windStreak * 0.34) * 0.6;
    float detail = t2.b;
    // 浪档越高，破碎泡沫与浪尖白沫越明显；风暴档直接读出"巨浪"
    float breaking = clamp((t1.a * 0.45 + t2.a * 0.75) * (0.82 + 0.26 * u_surge) * (1.0 + u_gust * 0.22)
      + smoothstep(0.45, 0.95, hCrest) * 0.30 * (u_surge - 1.0), 0.0, 1.0);
    breaking = smoothstep(0.22, 0.72, breaking);   // 掐掉低强度区域，避免满屏"脏点"
    float shoreBand = smoothstep(0.015, 0.09, depth) * (1.0 - smoothstep(0.09, 0.26, depth));

    vec2 delta = wp - u_boat.xy;
    float ca = cos(u_boat.z), sa = sin(u_boat.z);
    float behind = -(delta.x * ca + delta.y * sa);          // 船尾方向距离
    float lateral = -delta.x * sa + delta.y * ca;           // 横向偏移
    float trail = smoothstep(18.0, 30.0, behind) * (1.0 - smoothstep(40.0, 150.0, behind));
    float wake = exp(-pow((abs(lateral) - max(behind, 0.0) * 0.22) * 0.30, 2.0))
                 * trail * min(u_boatSpeed * 0.8, 1.0);
    float foam = foamMask(filaments, detail, breaking, shoreBand, wake);
    // 浪脊白沫：用 150px 中频纹理打散成一段一段（不连续成线）
    float crestBand = smoothstep(0.35, 0.9, hCrest) * smoothstep(0.5, 0.92, t1.b);
    foam = max(foam, crestBand * 0.42 * u_surge);
    // 顺风流线：风越大越明显，给"风推着海走"的方向感
    foam = max(foam, windStreak * (0.10 + 0.16 * u_surge) * (0.4 + u_gust * 0.85));
    foam = clamp(foam * 1.20, 0.0, 0.62);   // 泡沫仍是水面强特征，但不再是大面积纯白
    foam *= stFoam;
    // 冰海：白沫压住，改成"霜光条"——水面反冷白，而不是满屏浪花
    if (u_style >= 0.5 && u_style < 1.5) {
      float frost = smoothstep(0.50, 0.92, t1.b) * (0.40 + 0.40 * u_daylight);
      surf += vec3(0.14, 0.17, 0.18) * frost;
      foam = min(foam, 0.32);
    }
    // 墓场：泡沫发暗、发绿（浑水里的脏沫），不是亮白
    if (u_style >= 2.5 && u_style < 3.5) {
      foam *= 0.85;
    }
    // 裂谷：海沟边缘一圈冷蓝微光（深渊里的"沟缘光"，读得出地貌边界）
    if (u_style >= 4.5) {
      float edgeGlow = zones.y * smoothstep(0.0, 0.25, 1.0 - depth) * (0.3 + 0.7 * t0.b);
      surf += vec3(0.02, 0.05, 0.09) * edgeGlow;
    }
    // 浪峰散射提亮：白沫之外的"涌浪体积感"
    surf += vec3(0.012, 0.032, 0.032) * pow(max(hCrest, 0.0), 2.0) * (0.4 + 0.6 * detail);

    // alpha 混合：吸收决定海底可见度（参考 water = refraction*absorption + scatter*(1-absorption)）
    float alpha = clamp(max(absorbA, reflWeight * 0.95) + foam, 0.0, 1.0);
    // 逐图通透度：礁湖/渔村透底，墓场/裂谷更浑浊
    if (u_style < 0.5) alpha *= mix(1.0, 0.70, 1.0 - depth);
    else if (u_style < 2.5) alpha *= mix(1.0, 0.82, 1.0 - depth);
    else alpha = clamp(alpha + 0.14, 0.0, 1.0);
    vec3 color = surf;
    color = mix(color, u_foamColor * (0.55 + u_daylight * 0.65), foam * 0.85);
    // 墓场：水体往浑绿压一点，但保留水面明暗纹理
    if (u_style >= 2.5 && u_style < 3.5) color = mix(color, vec3(0.075, 0.115, 0.088), 0.18);

    // 距离雾（参考 1-exp(-pow(dist*uFog,1.3))）
    float fog = 1.0 - exp(-pow(dist * u_fogK * stFog, 1.3));
    color = mix(color, u_fogColor, fog);

    gl_FragColor = vec4(color * u_exposure, alpha);
  }
}
`;

export class SeaGL {
  constructor(canvas) {
    // 无 WebGL 设备不抛异常：返回 ok=false 的空壳，由 game 走 2D 海面兜底。
    // 同时保留 E2 的 2D 纸本海面兜底，供无 WebGL 场景直接渲染。
    this.ok = false;
    this.gl = null;
    this.canvas = canvas;
    let gl = null;
    try {
      gl = canvas && canvas.getContext ? canvas.getContext('webgl', {
        alpha: false,              // 最终 alpha 恒为 1（blendFuncSeparate 强制），不依赖 canvas alpha
        premultipliedAlpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      }) : null;
    } catch (e) { gl = null; }
    if (!gl) {
      // 无 WebGL 降级：改走 2D 纸本海面（同一群系色板 + 海床 + 水纹线）
      this.gl = null;
      this._2d = canvas && canvas.getContext ? canvas.getContext('2d') : null;
      this._fx = 2;
      this._style = 0;
      this._low = false;
      this._art = biomeArt('reef');
      return;
    }
    this.gl = gl;

    this._quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    try {
      this._prog = this._program(VERT, FRAG);
      this._u = this._uniforms(this._prog, [
      'u_cam', 'u_view', 'u_world', 'u_eye', 'u_time', 'u_pass',
      'u_seabed', 'u_water', 'u_waves', 'u_ampSum', 'u_steep', 'u_surge', 'u_gust', 'u_wind', 'u_low',
      'u_sun', 'u_sunColor', 'u_waterColor', 'u_skyTop', 'u_skyHorizon', 'u_fogColor',
      'u_daylight', 'u_rough', 'u_thick', 'u_refract', 'u_fogK', 'u_absorb',
        'u_foamColor', 'u_biomeColor', 'u_biomeK', 'u_style', 'u_fx', 'u_center', 'u_innerR', 'u_midR', 'u_boat', 'u_boatSpeed', 'u_exposure',
      ]);
    } catch (e) {
      this.gl = null;
      this._prog = null;
      return;
    }
    this._fx = 2;      // 画质档位：2 高 / 1 中 / 0 低
    this._style = 0;   // 0 礁湖 1 冰海 2 渔村 3 墓场 4 裂谷

    this._tex = gl.createTexture();
    this._texReady = false;
    gl.bindTexture(gl.TEXTURE_2D, this._tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this._waterTex = gl.createTexture();
    this._waterReady = false;
    gl.bindTexture(gl.TEXTURE_2D, this._waterTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    const TWO_PI = Math.PI * 2;
    const waves = [];
    let ampSum = 0;
    for (const l of CONFIG.sea.layers.slice(0, 3)) {
      const k = TWO_PI / l.wavelength;
      waves.push(l.dirX * k, l.dirY * k, l.speed * k, l.amp);
      ampSum += l.amp;
    }
    this._waveData = new Float32Array(waves);
    this._ampSum = ampSum;

    gl.disable(gl.DEPTH_TEST);
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.ok = true;
  }

  setSeabed(seabed) {
    this._seabed = seabed;
    this._texReady = false;
    this._map = seabed.mapGen.map;
    const biomes = (CONFIG.ocean && CONFIG.ocean.biomes) || {};
    // 地图模板自带的群系水色优先：五套图各自有独立色相，不依赖 config 里的旧群系名
    const pal = this._map.palette && this._map.palette.water;
    this._biome = pal || biomes[this._map.biome] || biomes.reef || { tint: { r: 30, g: 96, b: 110 }, k: 0.35 };
    // 地图自带的水体风格编号：shader 用它切换五套"水体结构"而不是只换色
    this._style = (pal && pal.style) || 0;
    this._art = biomeArt(this._map.biome || this._map.styleId);
    if (!this._art) this._art = biomeArt(['reef', 'ice', 'village', 'graveyard', 'trench'][this._style] || 'reef');
  }

  // 画质档位（low/mid/high）：决定碎金/气泡等增量细节
  setTier(tier) {
    this._fx = tier === 'low' ? 0 : tier === 'mid' ? 1 : 2;
    this._low = tier === 'low';
  }

  setWaterTile(tile) {
    this._waterTile = tile;
    this._waterReady = false;
  }

  // 低端机降级：少采一层法线纹理（路线图 §4）；调用方按帧耗时自动开启
  setLowQuality(on) {
    this._low = !!on;
  }

  _program(vs, fs) {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error('Shader: ' + gl.getShaderInfoLog(s));
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('Link: ' + gl.getProgramInfoLog(p));
    }
    return p;
  }

  _uniforms(prog, names) {
    const gl = this.gl;
    const u = {};
    for (const n of names) u[n] = gl.getUniformLocation(prog, n);
    return u;
  }

  _uploadOnce() {
    const gl = this.gl;
    if (!gl) return;
    if (!this._texReady && this._seabed) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this._seabed.canvas);
      this._texReady = true;
    }
    if (!this._waterReady && this._waterTile) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._waterTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this._waterTile);
      this._waterReady = true;
    }
  }

  _setup(cam, sea, pass, ship) {
    const gl = this.gl;
    if (!gl) return;
    const o = CONFIG.ocean;
    const u = this._u;
    gl.useProgram(this._prog);
    const loc = gl.getAttribLocation(this._prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this._quad);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(u.u_cam, cam.x, cam.y);
    gl.uniform2f(u.u_view, cam.viewW, cam.viewH);
    gl.uniform2f(u.u_world, CONFIG.world.width, CONFIG.world.height);
    gl.uniform2f(u.u_eye, cam.x + cam.viewW * 0.5, cam.y + cam.viewH * 0.5);
    gl.uniform1f(u.u_time, sea.time);
    gl.uniform1f(u.u_pass, pass);
    gl.uniform4fv(u.u_waves, this._waveData);
    gl.uniform1f(u.u_ampSum, this._ampSum);
    gl.uniform1f(u.u_steep, CONFIG.sea.steepness / this._ampSum);
    gl.uniform1f(u.u_surge, sea.surge === undefined ? 1 : sea.surge);
    gl.uniform1f(u.u_gust, sea.gust === undefined ? 0 : sea.gust);
    gl.uniform1f(u.u_low, this._low ? 1 : 0);
    const wd = sea.windDir || { x: 1, y: 0 };
    gl.uniform2f(u.u_wind, wd.x, wd.y);

    const art = this._art || biomeArt('reef');
    const s = norm3(o.sunDir[0], o.sunDir[1], o.sunDir[2]);
    gl.uniform3f(u.u_sun, s[0], s[1], s[2]);
    gl.uniform3f(u.u_sunColor, o.sunColor.r / 255, o.sunColor.g / 255, o.sunColor.b / 255);
    const wc = _hexRgb(art.water);
    const st = _hexRgb(art.skyTop);
    const sh = _hexRgb(art.skyHorizon);
    const fc = _hexRgb(art.fog);
    const fm = _hexRgb(art.foam);
    const bt = _hexRgb(art.tint);
    gl.uniform3f(u.u_waterColor, wc[0], wc[1], wc[2]);
    gl.uniform3f(u.u_skyTop, st[0], st[1], st[2]);
    gl.uniform3f(u.u_skyHorizon, sh[0], sh[1], sh[2]);
    gl.uniform3f(u.u_fogColor, fc[0], fc[1], fc[2]);
    gl.uniform1f(u.u_daylight, art.daylight);
    gl.uniform1f(u.u_rough, o.roughness);
    const thickK = [1.85, 1.55, 1.55, 1.85, 1.75][this._style | 0] || 1.55;
    gl.uniform1f(u.u_thick, o.thicknessScale * thickK);
    gl.uniform1f(u.u_refract, o.refract);
    gl.uniform1f(u.u_fogK, o.fogK);
    gl.uniform3f(u.u_absorb, o.absorb.r, o.absorb.g, o.absorb.b);
    gl.uniform3f(u.u_foamColor, fm[0], fm[1], fm[2]);
    gl.uniform3f(u.u_biomeColor, bt[0], bt[1], bt[2]);
    gl.uniform1f(u.u_biomeK, art.tintK);
    gl.uniform1f(u.u_style, this._style || 0);
    gl.uniform1f(u.u_fx, this._fx === undefined ? 2 : this._fx);
    gl.uniform1f(u.u_exposure, art.exposure || o.exposure);

    if (this._map) {
      gl.uniform2f(u.u_center, this._map.center.x, this._map.center.y);
      gl.uniform1f(u.u_innerR, this._map.innerR);
      gl.uniform1f(u.u_midR, this._map.midR);
    }
    if (ship) {
      gl.uniform3f(u.u_boat, ship.x, ship.y, ship.angle);
      gl.uniform1f(u.u_boatSpeed, ship.speedNorm || 0);
    } else {
      gl.uniform3f(u.u_boat, -9999, -9999, 0);
      gl.uniform1f(u.u_boatSpeed, 0);
    }
  }

  // 无 WebGL 降级海面：海床原图 + 群系墨色罩 + 纸本水纹线 + 光斑，低配仍与五海域同一套配色
  _render2D(cam, sea, ship) {
    const c = this._2d;
    if (!c) return;
    const cw = this.canvas.width, ch = this.canvas.height;
    const art = this._art || biomeArt('reef');
    const t = sea ? sea.time : 0;
    const sx = cw / Math.max(1, cam.viewW || 1);
    const sy = ch / Math.max(1, cam.viewH || 1);
    c.save();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = art.fog;
    c.fillRect(0, 0, cw, ch);
    if (this._seabed && this._seabed.canvas) {
      try {
        const W = CONFIG.world.width, H = CONFIG.world.height;
        const sw = Math.min(W - Math.max(0, cam.x), cam.viewW || W);
        const sh = Math.min(H - Math.max(0, cam.y), cam.viewH || H);
        if (sw > 0 && sh > 0) {
          const sc = this._seabed.canvas;
          const px = Math.max(0, cam.x) / W * sc.width;
          const py = Math.max(0, cam.y) / H * sc.height;
          const pw = sw / W * sc.width;
          const ph = sh / H * sc.height;
          c.globalAlpha = 0.88;
          c.drawImage(sc, px, py, pw, ph, 0, 0, cw, ch);
          c.globalAlpha = 1;
        }
      } catch (e) { /* 海床未就绪时退回纯色水 */ }
    }
    c.fillStyle = hexA(art.water, 0.60);
    c.fillRect(0, 0, cw, ch);
    // 纸本水纹：长弧线随波缓移，替代 GL 法线高光
    c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const yy = (((i * 0.13 + t * 0.004) % 1.12) - 0.06) * ch;
      c.strokeStyle = hexA(art.foam, 0.045 + (i % 3) * 0.022);
      c.lineWidth = Math.max(1, 1.4 * sx);
      c.beginPath();
      for (let k = 0; k <= 12; k++) {
        const xx = (k / 12) * cw;
        const wy = yy + Math.sin(k * 0.85 + t * 0.35 + i * 1.7) * 16 * sy
          + Math.sin(t * 0.22 + i) * 9 * sy;
        if (k === 0) c.moveTo(xx, wy); else c.lineTo(xx, wy);
      }
      c.stroke();
    }
    // 浅水光斑
    for (let i = 0; i < 7; i++) {
      const px = ((i * 0.19 + 0.07 + Math.sin(t * 0.12 + i) * 0.03) % 1) * cw;
      const py = ((i * 0.31 + 0.13 + Math.cos(t * 0.09 + i * 1.7) * 0.03) % 1) * ch;
      c.globalAlpha = 0.045 + 0.02 * Math.sin(t * 0.8 + i);
      c.fillStyle = art.glow;
      c.beginPath();
      c.ellipse(px, py, 70 * sx, 23 * sy, i * 0.7, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    if (ship) {
      const bx = (ship.x - cam.x) * sx, by = (ship.y - cam.y) * sy;
      c.strokeStyle = hexA(art.foam, 0.10 + 0.12 * (ship.speedNorm || 0));
      c.lineWidth = Math.max(1.2, 2 * sx);
      for (const sd of [-1, 1]) {
        c.beginPath();
        c.moveTo(bx + sd * 8 * sx, by + 14 * sy);
        c.quadraticCurveTo(bx + sd * 20 * sx, by + 46 * sy, bx + sd * 30 * sx, by + 92 * sy);
        c.stroke();
      }
    }
    // 纸页边缘压暗：中心亮、四角沉
    const grd = c.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25,
      cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(2,10,10,0.42)');
    c.fillStyle = grd;
    c.fillRect(0, 0, cw, ch);
    c.restore();
  }

  // 两趟：海底 → 水面（吸收用 GL alpha 混合，alpha 恒为 1）
  render(cam, sea, ship) {
    if (!this.gl) { this._render2D(cam, sea, ship); return; }
    const gl = this.gl;
    if (!this.ok || !gl || !this._prog) return;
    // 画布会在 resize/旋转时重建后备缓冲，视口必须每帧跟回整窗，否则右侧/下侧留黑带
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this._uploadOnce();

    // ① 海底
    this._setup(cam, sea, 0, ship);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._tex);
    gl.uniform1i(this._u.u_seabed, 0);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // ② 水面（source-over 颜色混合；alpha 通道强制写 1，保证最终不透明）
    this._setup(cam, sea, 1, ship);
    gl.bindTexture(gl.TEXTURE_2D, this._waterTex);
    gl.uniform1i(this._u.u_water, 0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }
}

function norm3(x, y, z) {
  const l = Math.sqrt(x * x + y * y + z * z);
  return [x / l, y / l, z / l];
}
