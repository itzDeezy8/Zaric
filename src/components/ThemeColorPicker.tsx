import React from 'react';
import { Palette, RotateCcw, Zap, Check } from 'lucide-react';

export const DEFAULT_RA_THEME_COLOR = '#a855f7';
export const THEME_COLOR_STORAGE_KEY = 'zaric_theme_color';

export interface ThemeColorPreset {
  name: string;
  hex: string;
  swatchClass: string;
  themeNote?: string;
}

export const RA_THEME_PRESETS: ThemeColorPreset[] = [
  { name: 'Galaxy Purple', hex: '#a855f7', swatchClass: 'bg-[#a855f7]' },
  { name: 'Storm Violet', hex: '#8b5cf6', swatchClass: 'bg-[#8b5cf6]' },
  { name: 'Marina Tide', hex: '#06b6d4', swatchClass: 'bg-[#06b6d4]' },
  { name: 'Ra-Sekhem Gold', hex: '#f59e0b', swatchClass: 'bg-[#f59e0b]' },
  { name: 'Malakai Rift', hex: '#ef4444', swatchClass: 'bg-[#ef4444]' },
  { name: 'Igniss Ember', hex: '#ea580c', swatchClass: 'bg-[#ea580c]' },
  { name: 'Terran Moss', hex: '#10b981', swatchClass: 'bg-[#10b981]' },
  { name: 'Kael Shadow', hex: '#6366f1', swatchClass: 'bg-[#6366f1]' },
  { name: 'Solene Silver', hex: '#e4e4e7', swatchClass: 'bg-[#e4e4e7]' },
];

export const SAGA_THEME_PRESETS: ThemeColorPreset[] = [
  {
    name: 'Unscripted Storm',
    hex: '#9333ea',
    swatchClass: 'bg-[#9333ea]',
    themeNote: 'Zaric’s lightning & Five Points resolve',
  },
  {
    name: 'Porchlight Hymn',
    hex: '#eab308',
    swatchClass: 'bg-[#eab308]',
    themeNote: 'Mississippi evening warmth & faith',
  },
  {
    name: 'Red Clay Roots',
    hex: '#c2410c',
    swatchClass: 'bg-[#c2410c]',
    themeNote: 'Southern earth, family & farming fields',
  },
  {
    name: 'River Elder Teal',
    hex: '#0d9488',
    swatchClass: 'bg-[#0d9488]',
    themeNote: 'Southern river current & realm threshold',
  },
  {
    name: 'Divine Dawn',
    hex: '#38bdf8',
    swatchClass: 'bg-[#38bdf8]',
    themeNote: 'Open sky after the storm & grace',
  },
  {
    name: 'Time-Rift Cobalt',
    hex: '#3b82f6',
    swatchClass: 'bg-[#3b82f6]',
    themeNote: 'Chronoveth fractures & unlinear time',
  },
  {
    name: 'Veil Crimson',
    hex: '#e11d48',
    swatchClass: 'bg-[#e11d48]',
    themeNote: 'Demon Realm breach & sacrifice cost',
  },
  {
    name: 'Midnight Bayou',
    hex: '#4f46e5',
    swatchClass: 'bg-[#4f46e5]',
    themeNote: 'Hard streets after dark & exile shadow',
  },
];

export function normalizeHexColor(value: string | null | undefined): string {
  const trimmed = (value || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_RA_THEME_COLOR;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map(n => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(
  base: [number, number, number],
  target: [number, number, number],
  weight: number
): string {
  return rgbToHex(
    base[0] * (1 - weight) + target[0] * weight,
    base[1] * (1 - weight) + target[1] * weight,
    base[2] * (1 - weight) + target[2] * weight
  );
}

/**
 * Updates :root CSS variables globally so every Zaric Lightning crest, header,
 * highlight, border, focus state, and primary button adapts immediately.
 */
export function applyThemeColorToRoot(rawHex: string): string {
  const safeHex = normalizeHexColor(rawHex);
  if (typeof document === 'undefined') return safeHex;

  const root = document.documentElement;
  const base = hexToRgb(safeHex);
  const white: [number, number, number] = [255, 255, 255];
  const obsidian: [number, number, number] = [9, 9, 13];

  const shades: Record<string, string> = {
    '50': mixRgb(base, white, 0.92),
    '100': mixRgb(base, white, 0.84),
    '200': mixRgb(base, white, 0.66),
    '300': mixRgb(base, white, 0.44),
    '400': mixRgb(base, white, 0.22),
    '500': safeHex,
    '600': mixRgb(base, obsidian, 0.18),
    '700': mixRgb(base, obsidian, 0.36),
    '800': mixRgb(base, obsidian, 0.54),
    '900': mixRgb(base, obsidian, 0.72),
    '950': mixRgb(base, obsidian, 0.84),
  };

  for (const [step, value] of Object.entries(shades)) {
    root.style.setProperty(`--color-amber-${step}`, value);
  }

  root.style.setProperty('--ra-accent', safeHex);
  root.style.setProperty('--ra-accent-light', shades['400']);
  root.style.setProperty('--ra-accent-dark', shades['700']);
  root.style.setProperty('--solar-amber', safeHex);
  root.style.setProperty('--solar-gold', shades['400']);

  return safeHex;
}

interface ThemeColorPickerProps {
  themeColor: string;
  onChangeThemeColor: (hex: string) => void;
}

export const ThemeColorPicker: React.FC<ThemeColorPickerProps> = ({
  themeColor,
  onChangeThemeColor,
}) => {
  const activeHex = normalizeHexColor(themeColor);
  const allPresets = [...RA_THEME_PRESETS, ...SAGA_THEME_PRESETS];
  const activePreset = allPresets.find(p => p.hex.toLowerCase() === activeHex);

  return (
    <div className="bg-[#111118] border border-amber-500/30 rounded-xl p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#232331]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-zinc-100 flex items-center gap-1.5">
              <span>Zaric Crest &amp; Global Accent Theme</span>
            </h3>
            <p className="text-[11px] text-zinc-400">
              Updates Zaric&apos;s lightning emblem, headers, highlights, and action buttons across the entire interface.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-[11px] font-mono tabular-nums text-amber-300">
            {activePreset ? `${activePreset.name} · ${activeHex.toUpperCase()}` : activeHex.toUpperCase()}
          </span>
          {activeHex !== DEFAULT_RA_THEME_COLOR && (
            <button
              type="button"
              onClick={() => onChangeThemeColor(DEFAULT_RA_THEME_COLOR)}
              className="px-2.5 py-1 rounded-md bg-[#181824] hover:bg-[#222234] border border-[#2c2c3f] text-[11px] text-zinc-300 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Reset back to Galaxy Purple"
            >
              <RotateCcw className="w-3 h-3 text-amber-400" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Swatch Presets + Custom Picker */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
        <div className="md:col-span-2 bg-[#09090e] border border-[#232331] rounded-xl p-3 space-y-4">
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              <span>Character &amp; Element Colors</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {RA_THEME_PRESETS.map(preset => {
                const selected = activeHex === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => onChangeThemeColor(preset.hex)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                        : 'bg-[#12121b] hover:bg-[#191926] border-[#262638] text-zinc-300'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-sm shrink-0 border border-white/20 flex items-center justify-center ${preset.swatchClass}`}
                    >
                      {selected && <Check className="w-2.5 h-2.5 text-black stroke-[3]" />}
                    </span>
                    <span className="text-[11px] font-medium truncate">{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#1c1c28] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div className="text-[11px] font-medium text-zinc-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Where Lightning Learns to Stay — Saga Theme Palette</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">
                Realms, Faith &amp; Storm Motifs
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SAGA_THEME_PRESETS.map(preset => {
                const selected = activeHex === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => onChangeThemeColor(preset.hex)}
                    title={preset.themeNote ? `${preset.name}: ${preset.themeNote}` : preset.name}
                    className={`flex items-start gap-2 px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                        : 'bg-[#12121b] hover:bg-[#191926] border-[#262638] text-zinc-300'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 mt-0.5 rounded-sm shrink-0 border border-white/20 flex items-center justify-center ${preset.swatchClass}`}
                    >
                      {selected && <Check className="w-2.5 h-2.5 text-black stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium truncate">{preset.name}</div>
                      {preset.themeNote && (
                        <div className="text-[10px] text-zinc-500 truncate">{preset.themeNote}</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Custom Color Wheel + Live Zaric Preview */}
        <div className="bg-[#09090e] border border-[#232331] rounded-xl p-3 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-zinc-400">
                Custom Color
              </div>
              <div className="text-[11px] text-zinc-300 mt-0.5">
                Pick any exact shade
              </div>
            </div>
            <label className="relative cursor-pointer flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#151520] hover:bg-[#1d1d2d] border border-amber-500/40 text-xs font-mono text-amber-300">
              <input
                type="color"
                aria-label="Choose custom Zaric accent color"
                value={activeHex}
                onChange={e => onChangeThemeColor(normalizeHexColor(e.target.value))}
                className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
              />
              <span>{activeHex.toUpperCase()}</span>
            </label>
          </div>

          <div className="pt-2 border-t border-[#1e1e2b] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-amber-500/20 border border-amber-500/50 flex items-center justify-center">
                <Zap className="w-4 h-4 text-amber-400" />
              </span>
              <span className="text-xs font-solar font-semibold text-amber-300">
                ZARIC
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-amber-500 text-black text-[11px] font-semibold whitespace-nowrap">
              Active Button
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
