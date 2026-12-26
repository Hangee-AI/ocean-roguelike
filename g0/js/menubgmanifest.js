// 自动生成：tools/p24/sync_menu_bg.mjs（来源 docs/P24/bg/manifest.json）
// 请勿手改；美术线更新分层素材后重跑同步脚本。
export const MENU_BG_MANIFEST = {
  "version": "P24-BG-v1",
  "mode": "layered",
  "source": "docs/P24/bg/manifest.json",
  "rotation": {
    "hold": 10,
    "fade": 1.8,
    "midFade": 1.4,
    "lowFade": 0.8
  },
  "compositing": {
    "background_fill": "#06161B",
    "overscan_scale": 1.06
  },
  "lantern": {
    "breath_period_s": 3.8,
    "opacity_range": [
      0.82,
      1
    ],
    "second_harmonic_period_s": 6.1,
    "second_harmonic_weight": 0.3,
    "min_opacity": 0.82
  },
  "scenes": [
    {
      "id": "ink-tide-home",
      "label": "墨潮归航",
      "order": 1,
      "layers": [
        {
          "id": "far",
          "hi": "assets/art/p24/bg/ink-tide-home/far-1280x720.webp",
          "lo": "assets/art/p24/bg/ink-tide-home/far-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 6,
            "y_px_1280": 3,
            "x_ratio_1280": 0.0047,
            "y_ratio_1280": 0.0042,
            "period_x_s": 26,
            "period_y_s": 31,
            "phase_rad": 0,
            "speed_note": "最慢，远山/巨构/星只做轻微漂移"
          }
        },
        {
          "id": "mid",
          "hi": "assets/art/p24/bg/ink-tide-home/mid-1280x720.webp",
          "lo": "assets/art/p24/bg/ink-tide-home/mid-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 14,
            "y_px_1280": 5,
            "x_ratio_1280": 0.0109,
            "y_ratio_1280": 0.0069,
            "period_x_s": 19,
            "period_y_s": 23,
            "phase_rad": 0.8,
            "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
          }
        },
        {
          "id": "near",
          "hi": "assets/art/p24/bg/ink-tide-home/near-1280x720.webp",
          "lo": "assets/art/p24/bg/ink-tide-home/near-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 26,
            "y_px_1280": 9,
            "x_ratio_1280": 0.0203,
            "y_ratio_1280": 0.0125,
            "period_x_s": 13,
            "period_y_s": 17,
            "phase_rad": 1.7,
            "fog_flow_px_s_1280": 14,
            "fog_flow_ratio_w_per_s": 0.0109,
            "fog_direction": "right_to_left",
            "fog_band_y": [
              0.5,
              0.78
            ],
            "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
          }
        },
        {
          "id": "light",
          "hi": "assets/art/p24/bg/ink-tide-home/light-1280x720.webp",
          "lo": "assets/art/p24/bg/ink-tide-home/light-844x390.webp",
          "blend": "screen",
          "motion": {
            "x_px_1280": 3,
            "y_px_1280": 2,
            "period_x_s": 7.6,
            "period_y_s": 9.2,
            "phase_rad": 0,
            "breath_period_s": 3.8,
            "breath_opacity": [
              0.82,
              1
            ],
            "blend": "screen/lighter",
            "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
          }
        }
      ],
      "composite": {
        "hi": "assets/art/p24/bg/ink-tide-home/composite-1280x720.webp",
        "lo": "assets/art/p24/bg/ink-tide-home/composite-844x390.webp"
      },
      "motion": {
        "far": {
          "x_px_1280": 6,
          "y_px_1280": 3,
          "x_ratio_1280": 0.0047,
          "y_ratio_1280": 0.0042,
          "period_x_s": 26,
          "period_y_s": 31,
          "phase_rad": 0,
          "speed_note": "最慢，远山/巨构/星只做轻微漂移"
        },
        "mid": {
          "x_px_1280": 14,
          "y_px_1280": 5,
          "x_ratio_1280": 0.0109,
          "y_ratio_1280": 0.0069,
          "period_x_s": 19,
          "period_y_s": 23,
          "phase_rad": 0.8,
          "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
        },
        "near": {
          "x_px_1280": 26,
          "y_px_1280": 9,
          "x_ratio_1280": 0.0203,
          "y_ratio_1280": 0.0125,
          "period_x_s": 13,
          "period_y_s": 17,
          "phase_rad": 1.7,
          "fog_flow_px_s_1280": 14,
          "fog_flow_ratio_w_per_s": 0.0109,
          "fog_direction": "right_to_left",
          "fog_band_y": [
            0.5,
            0.78
          ],
          "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
        },
        "light": {
          "x_px_1280": 3,
          "y_px_1280": 2,
          "period_x_s": 7.6,
          "period_y_s": 9.2,
          "phase_rad": 0,
          "breath_period_s": 3.8,
          "breath_opacity": [
            0.82,
            1
          ],
          "blend": "screen/lighter",
          "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
        }
      },
      "fogBand": [
        0.5,
        0.78
      ]
    },
    {
      "id": "leviathan-night",
      "label": "沉渊巨影",
      "order": 2,
      "layers": [
        {
          "id": "far",
          "hi": "assets/art/p24/bg/leviathan-night/far-1280x720.webp",
          "lo": "assets/art/p24/bg/leviathan-night/far-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 6,
            "y_px_1280": 3,
            "x_ratio_1280": 0.0047,
            "y_ratio_1280": 0.0042,
            "period_x_s": 26,
            "period_y_s": 31,
            "phase_rad": 0,
            "speed_note": "最慢，远山/巨构/星只做轻微漂移"
          }
        },
        {
          "id": "mid",
          "hi": "assets/art/p24/bg/leviathan-night/mid-1280x720.webp",
          "lo": "assets/art/p24/bg/leviathan-night/mid-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 14,
            "y_px_1280": 5,
            "x_ratio_1280": 0.0109,
            "y_ratio_1280": 0.0069,
            "period_x_s": 19,
            "period_y_s": 23,
            "phase_rad": 0.8,
            "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
          }
        },
        {
          "id": "near",
          "hi": "assets/art/p24/bg/leviathan-night/near-1280x720.webp",
          "lo": "assets/art/p24/bg/leviathan-night/near-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 26,
            "y_px_1280": 9,
            "x_ratio_1280": 0.0203,
            "y_ratio_1280": 0.0125,
            "period_x_s": 13,
            "period_y_s": 17,
            "phase_rad": 1.7,
            "fog_flow_px_s_1280": 14,
            "fog_flow_ratio_w_per_s": 0.0109,
            "fog_direction": "right_to_left",
            "fog_band_y": [
              0.58,
              0.84
            ],
            "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
          }
        },
        {
          "id": "light",
          "hi": "assets/art/p24/bg/leviathan-night/light-1280x720.webp",
          "lo": "assets/art/p24/bg/leviathan-night/light-844x390.webp",
          "blend": "screen",
          "motion": {
            "x_px_1280": 3,
            "y_px_1280": 2,
            "period_x_s": 7.6,
            "period_y_s": 9.2,
            "phase_rad": 1.3,
            "breath_period_s": 3.8,
            "breath_opacity": [
              0.82,
              1
            ],
            "blend": "screen/lighter",
            "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
          }
        }
      ],
      "composite": {
        "hi": "assets/art/p24/bg/leviathan-night/composite-1280x720.webp",
        "lo": "assets/art/p24/bg/leviathan-night/composite-844x390.webp"
      },
      "motion": {
        "far": {
          "x_px_1280": 6,
          "y_px_1280": 3,
          "x_ratio_1280": 0.0047,
          "y_ratio_1280": 0.0042,
          "period_x_s": 26,
          "period_y_s": 31,
          "phase_rad": 0,
          "speed_note": "最慢，远山/巨构/星只做轻微漂移"
        },
        "mid": {
          "x_px_1280": 14,
          "y_px_1280": 5,
          "x_ratio_1280": 0.0109,
          "y_ratio_1280": 0.0069,
          "period_x_s": 19,
          "period_y_s": 23,
          "phase_rad": 0.8,
          "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
        },
        "near": {
          "x_px_1280": 26,
          "y_px_1280": 9,
          "x_ratio_1280": 0.0203,
          "y_ratio_1280": 0.0125,
          "period_x_s": 13,
          "period_y_s": 17,
          "phase_rad": 1.7,
          "fog_flow_px_s_1280": 14,
          "fog_flow_ratio_w_per_s": 0.0109,
          "fog_direction": "right_to_left",
          "fog_band_y": [
            0.58,
            0.84
          ],
          "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
        },
        "light": {
          "x_px_1280": 3,
          "y_px_1280": 2,
          "period_x_s": 7.6,
          "period_y_s": 9.2,
          "phase_rad": 1.3,
          "breath_period_s": 3.8,
          "breath_opacity": [
            0.82,
            1
          ],
          "blend": "screen/lighter",
          "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
        }
      },
      "fogBand": [
        0.58,
        0.84
      ]
    },
    {
      "id": "reef-ring-moon",
      "label": "礁环残月",
      "order": 3,
      "layers": [
        {
          "id": "far",
          "hi": "assets/art/p24/bg/reef-ring-moon/far-1280x720.webp",
          "lo": "assets/art/p24/bg/reef-ring-moon/far-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 6,
            "y_px_1280": 3,
            "x_ratio_1280": 0.0047,
            "y_ratio_1280": 0.0042,
            "period_x_s": 26,
            "period_y_s": 31,
            "phase_rad": 0,
            "speed_note": "最慢，远山/巨构/星只做轻微漂移"
          }
        },
        {
          "id": "mid",
          "hi": "assets/art/p24/bg/reef-ring-moon/mid-1280x720.webp",
          "lo": "assets/art/p24/bg/reef-ring-moon/mid-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 14,
            "y_px_1280": 5,
            "x_ratio_1280": 0.0109,
            "y_ratio_1280": 0.0069,
            "period_x_s": 19,
            "period_y_s": 23,
            "phase_rad": 0.8,
            "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
          }
        },
        {
          "id": "near",
          "hi": "assets/art/p24/bg/reef-ring-moon/near-1280x720.webp",
          "lo": "assets/art/p24/bg/reef-ring-moon/near-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 26,
            "y_px_1280": 9,
            "x_ratio_1280": 0.0203,
            "y_ratio_1280": 0.0125,
            "period_x_s": 13,
            "period_y_s": 17,
            "phase_rad": 1.7,
            "fog_flow_px_s_1280": 14,
            "fog_flow_ratio_w_per_s": 0.0109,
            "fog_direction": "right_to_left",
            "fog_band_y": [
              0.38,
              0.72
            ],
            "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
          }
        },
        {
          "id": "light",
          "hi": "assets/art/p24/bg/reef-ring-moon/light-1280x720.webp",
          "lo": "assets/art/p24/bg/reef-ring-moon/light-844x390.webp",
          "blend": "screen",
          "motion": {
            "x_px_1280": 3,
            "y_px_1280": 2,
            "period_x_s": 7.6,
            "period_y_s": 9.2,
            "phase_rad": 2.4,
            "breath_period_s": 3.8,
            "breath_opacity": [
              0.82,
              1
            ],
            "blend": "screen/lighter",
            "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
          }
        }
      ],
      "composite": {
        "hi": "assets/art/p24/bg/reef-ring-moon/composite-1280x720.webp",
        "lo": "assets/art/p24/bg/reef-ring-moon/composite-844x390.webp"
      },
      "motion": {
        "far": {
          "x_px_1280": 6,
          "y_px_1280": 3,
          "x_ratio_1280": 0.0047,
          "y_ratio_1280": 0.0042,
          "period_x_s": 26,
          "period_y_s": 31,
          "phase_rad": 0,
          "speed_note": "最慢，远山/巨构/星只做轻微漂移"
        },
        "mid": {
          "x_px_1280": 14,
          "y_px_1280": 5,
          "x_ratio_1280": 0.0109,
          "y_ratio_1280": 0.0069,
          "period_x_s": 19,
          "period_y_s": 23,
          "phase_rad": 0.8,
          "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
        },
        "near": {
          "x_px_1280": 26,
          "y_px_1280": 9,
          "x_ratio_1280": 0.0203,
          "y_ratio_1280": 0.0125,
          "period_x_s": 13,
          "period_y_s": 17,
          "phase_rad": 1.7,
          "fog_flow_px_s_1280": 14,
          "fog_flow_ratio_w_per_s": 0.0109,
          "fog_direction": "right_to_left",
          "fog_band_y": [
            0.38,
            0.72
          ],
          "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
        },
        "light": {
          "x_px_1280": 3,
          "y_px_1280": 2,
          "period_x_s": 7.6,
          "period_y_s": 9.2,
          "phase_rad": 2.4,
          "breath_period_s": 3.8,
          "breath_opacity": [
            0.82,
            1
          ],
          "blend": "screen/lighter",
          "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
        }
      },
      "fogBand": [
        0.38,
        0.72
      ]
    },
    {
      "id": "lantern-cove",
      "label": "灯窟雾港",
      "order": 4,
      "layers": [
        {
          "id": "far",
          "hi": "assets/art/p24/bg/lantern-cove/far-1280x720.webp",
          "lo": "assets/art/p24/bg/lantern-cove/far-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 6,
            "y_px_1280": 3,
            "x_ratio_1280": 0.0047,
            "y_ratio_1280": 0.0042,
            "period_x_s": 26,
            "period_y_s": 31,
            "phase_rad": 0,
            "speed_note": "最慢，远山/巨构/星只做轻微漂移"
          }
        },
        {
          "id": "mid",
          "hi": "assets/art/p24/bg/lantern-cove/mid-1280x720.webp",
          "lo": "assets/art/p24/bg/lantern-cove/mid-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 14,
            "y_px_1280": 5,
            "x_ratio_1280": 0.0109,
            "y_ratio_1280": 0.0069,
            "period_x_s": 19,
            "period_y_s": 23,
            "phase_rad": 0.8,
            "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
          }
        },
        {
          "id": "near",
          "hi": "assets/art/p24/bg/lantern-cove/near-1280x720.webp",
          "lo": "assets/art/p24/bg/lantern-cove/near-844x390.webp",
          "blend": "source-over",
          "motion": {
            "x_px_1280": 26,
            "y_px_1280": 9,
            "x_ratio_1280": 0.0203,
            "y_ratio_1280": 0.0125,
            "period_x_s": 13,
            "period_y_s": 17,
            "phase_rad": 1.7,
            "fog_flow_px_s_1280": 14,
            "fog_flow_ratio_w_per_s": 0.0109,
            "fog_direction": "right_to_left",
            "fog_band_y": [
              0.68,
              0.9
            ],
            "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
          }
        },
        {
          "id": "light",
          "hi": "assets/art/p24/bg/lantern-cove/light-1280x720.webp",
          "lo": "assets/art/p24/bg/lantern-cove/light-844x390.webp",
          "blend": "screen",
          "motion": {
            "x_px_1280": 3,
            "y_px_1280": 2,
            "period_x_s": 7.6,
            "period_y_s": 9.2,
            "phase_rad": 3.1,
            "breath_period_s": 3.8,
            "breath_opacity": [
              0.82,
              1
            ],
            "blend": "screen/lighter",
            "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
          }
        }
      ],
      "composite": {
        "hi": "assets/art/p24/bg/lantern-cove/composite-1280x720.webp",
        "lo": "assets/art/p24/bg/lantern-cove/composite-844x390.webp"
      },
      "motion": {
        "far": {
          "x_px_1280": 6,
          "y_px_1280": 3,
          "x_ratio_1280": 0.0047,
          "y_ratio_1280": 0.0042,
          "period_x_s": 26,
          "period_y_s": 31,
          "phase_rad": 0,
          "speed_note": "最慢，远山/巨构/星只做轻微漂移"
        },
        "mid": {
          "x_px_1280": 14,
          "y_px_1280": 5,
          "x_ratio_1280": 0.0109,
          "y_ratio_1280": 0.0069,
          "period_x_s": 19,
          "period_y_s": 23,
          "phase_rad": 0.8,
          "speed_note": "海面/船/礁跟随，幅度约为 far 的 2.3 倍"
        },
        "near": {
          "x_px_1280": 26,
          "y_px_1280": 9,
          "x_ratio_1280": 0.0203,
          "y_ratio_1280": 0.0125,
          "period_x_s": 13,
          "period_y_s": 17,
          "phase_rad": 1.7,
          "fog_flow_px_s_1280": 14,
          "fog_flow_ratio_w_per_s": 0.0109,
          "fog_direction": "right_to_left",
          "fog_band_y": [
            0.68,
            0.9
          ],
          "speed_note": "前景浪/雨/雾片最快；雾带另做 14px/s 横向流动"
        },
        "light": {
          "x_px_1280": 3,
          "y_px_1280": 2,
          "period_x_s": 7.6,
          "period_y_s": 9.2,
          "phase_rad": 3.1,
          "breath_period_s": 3.8,
          "breath_opacity": [
            0.82,
            1
          ],
          "blend": "screen/lighter",
          "speed_note": "灯火呼吸 3.8s，透明度 0.82–1.0，不闪烁、不熄灭"
        }
      },
      "fogBand": [
        0.68,
        0.9
      ]
    }
  ]
};
