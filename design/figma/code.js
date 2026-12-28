// Cogni design file. A local Figma development plugin: run it once in a new,
// empty design file and it builds the iPhone app's tokens, styles, components
// and screens. Values come from ios/Cogni/Cogni (Theme.swift, Token.swift,
// TrainingArc.swift, ShopView.swift, ...). Plain JS, no build step, no network.
//
// Order: helpers, foundations (data and builders), components, screens, cover, run.
// It never deletes or edits anything that is already in the file.

// ---------------------------------------------------------------- state

const MARK = 'cogni-design-file';
const problems = [];            // everything that went wrong, reported at the end
const V = {};                   // color key -> Variable
const SPACE = {};               // number -> Variable
const RADIUS = {};              // number -> Variable
const TS = {};                  // text style name -> { style, font, size, lh, ls }
const FX = {};                  // effect style name -> { style, effects }
const C = {};                   // component name -> { node, variants, props, first }
const SCREENS = {};             // screen name -> frame
const FONT = {};                // weight -> FontName
const want = new Map();         // node id -> { w, h, at }
let pending = [];               // style assignments waiting to be awaited
let colorCollection = null;
let lightMode = null;           // mode id, or null when the plan allows one mode only
let onSF = false;
let farewell;                   // shown by Figma after the plugin closes

function problem(where, error) {
  const text = where + ': ' + (error && error.message ? error.message : String(error));
  problems.push(text);
  console.error('[Cogni] ' + text);
}

async function attempt(where, work) {
  try {
    return await work();
  } catch (error) {
    problem(where, error);
    return null;
  } finally {
    try { await flush(); } catch (error) { problem(where + ' (styles)', error); }
  }
}

async function flush() {
  const now = pending;
  pending = [];
  await Promise.all(now);
}

// ---------------------------------------------------------------- colour data

function g(v) { return [v, v, v]; }

// key, name in Figma, dark, light, name in Swift, what it is for, scopes
const SURFACE = ['FRAME_FILL', 'SHAPE_FILL'];
const MARKS = ['TEXT_FILL', 'SHAPE_FILL', 'STROKE_COLOR'];
const ANY = ['ALL_SCOPES'];
const COLORS = [
  ['screen', 'Surface/Screen', g(0), g(255), 'Color.cogniScreen', 'The page.', SURFACE],
  ['card', 'Surface/Card', g(26), g(243), 'Color.cogniCard', 'Cards and rows on the page.', SURFACE],
  ['raised', 'Surface/Raised', g(40), g(232), 'Color.cogniRaised', 'Strips, tracks and quiet buttons on a card.', SURFACE],
  ['foot', 'Surface/Foot', g(32), g(236), 'Color.cogniFoot', 'The darker strip at the bottom of a card.', SURFACE],
  ['line', 'Border/Line', g(50), g(222), 'Color.cogniLine', 'Hairlines and dividers.', ANY],
  ['ink', 'Text/Ink', g(255), g(0), 'Color.cogniInk', 'Main text and icons.', MARKS],
  ['muted', 'Text/Muted', g(152), g(112), 'Color.cogniMuted', 'Secondary text.', MARKS],
  ['faint', 'Text/Faint', g(110), g(150), 'Color.cogniFaint', 'Tertiary text and chevrons.', MARKS],
  ['accent', 'Action/Accent', g(255), g(0), 'Color.cogniAccent', 'The one primary button on a screen.', ANY],
  ['accentDeep', 'Action/Accent pressed', g(200), g(48), 'Color.cogniAccentDeep', 'The primary button under a finger.', ANY],
  ['onAccent', 'Action/On accent', g(0), g(255), 'Color.cogniOnAccent', 'Text and icons on the accent.', ANY],
  ['switch', 'Action/Switch', g(140), g(60), 'Color.cogniSwitch', 'A switch that is on, and the start of the training arc.', ANY],
  ['high', 'Score/High', [48, 209, 88], [52, 199, 89], 'Color.cogniHigh', 'Score 110 and up, and Easy. System green.', ANY],
  ['mid', 'Score/Mid', [255, 214, 0], [255, 204, 0], 'Color.cogniMid', 'Score 90 to 109, and Medium. System yellow.', ANY],
  ['low', 'Score/Low', [255, 66, 69], [255, 56, 60], 'Color.cogniLow', 'Score below 90, and Hard. System red.', ANY],
  ['shine', 'Token/Shine', [255, 240, 170], [255, 240, 170], 'Token.shine', 'Bright lip of the coin.', ANY],
  ['goldLight', 'Token/Light', [255, 221, 92], [255, 221, 92], 'Token.light', 'Top of the coin face.', ANY],
  ['gold', 'Token/Mid', [255, 190, 20], [255, 190, 20], 'Token.mid', 'The gold: coin face, flame, record badge.', ANY],
  ['goldDeep', 'Token/Deep', [232, 150, 0], [232, 150, 0], 'Token.deep', 'Bottom of the coin face.', ANY],
  ['groove', 'Token/Groove', [205, 125, 0], [205, 125, 0], 'Token.groove', 'Groove inside the rim.', ANY],
  ['goldMark', 'Token/Mark', [168, 98, 0], [168, 98, 0], 'Token.mark', 'The pressed hourglass.', ANY],
  ['goldEdge', 'Token/Edge', [176, 104, 0], [176, 104, 0], 'Token.edge', 'The side of the coin.', ANY],
  ['glow1', 'Glow/1 Rest', g(48), g(220), 'Color.glowRing[0]', 'Travelling light, unlit hairline.', ANY],
  ['glow2', 'Glow/2', g(96), g(180), 'Color.glowRing[1]', 'Travelling light, tail.', ANY],
  ['glow3', 'Glow/3', g(176), g(125), 'Color.glowRing[2]', 'Travelling light.', ANY],
  ['glow4', 'Glow/4 Peak', g(255), g(40), 'Color.glowRing[3]', 'Travelling light, brightest.', ANY],
  ['glow5', 'Glow/5', g(190), g(120), 'Color.glowRing[4]', 'Travelling light.', ANY],
  ['glow6', 'Glow/6', g(92), g(185), 'Color.glowRing[5]', 'Travelling light, head.', ANY],
  ['hit', 'Feedback/Right', [96, 108, 103], [47, 110, 69], 'NBackPalette.hit', 'N-Back button after a right answer.', ANY],
  ['miss', 'Feedback/Wrong', [111, 89, 90], [168, 70, 59], 'NBackPalette.miss', 'N-Back button after a wrong answer.', ANY],
  ['glass', 'System/Glass', g(25), g(250), null, 'Stand-in for Liquid Glass (tab bar, close button). Dark measured from screenshots, light estimated.', ANY],
  ['glassLine', 'System/Glass edge', g(49), g(226), null, 'Edge of the glass. Dark measured from screenshots, light estimated.', ANY],
  ['glassThumb', 'System/Glass selected', g(60), g(228), null, 'Selected item on glass. Dark measured from screenshots, light estimated.', ANY],
  ['segTrack', 'System/Segment track', [28, 28, 31], [238, 238, 240], null, 'Segmented control track. Dark measured from screenshots, light estimated.', ANY],
  ['segThumb', 'System/Segment selected', [90, 90, 95], g(255), null, 'Selected segment. Dark measured from screenshots, light estimated.', ANY],
  ['scrim', 'Overlay/Scrim', [0, 0, 0, 0.5], [0, 0, 0, 0.5], null, 'Over a locked app icon, and under a sheet.', ANY]
];
const RAW = {};
COLORS.forEach(function (c) { RAW[c[0]] = rgba(c[2]); });

function rgba(v) { return { r: v[0] / 255, g: v[1] / 255, b: v[2] / 255, a: v.length > 3 ? v[3] : 1 }; }
function hex(v) {
  const s = v.slice(0, 3).map(function (n) { return ('0' + n.toString(16)).slice(-2).toUpperCase(); }).join('');
  return '#' + s + (v.length > 3 ? ' ' + Math.round(v[3] * 100) + '%' : '');
}

const SPACES = [2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 48];
const RADII = [
  [6, 'radius/6 badge', 'Badges'], [8, 'radius/8 chip', 'Category chips, N-Back squares'],
  [10, 'radius/10 button', 'Buttons, app icons'], [12, 'radius/12 inset', 'Boxes inside a card'],
  [16, 'radius/16 card', 'Cards, tiles, keys'], [26, 'radius/26 list', 'System list groups'],
  [38, 'radius/38 sheet', 'System sheets'], [999, 'radius/full', 'Capsules and circles']
];

// name, size, weight, line height, tracking on SF Pro, where it is used
const TYPE = [
  ['Display/Countdown', 120, 'Light', 144, 0, '3, 2, 1 before a game'],
  ['Display/Result', 76, 'Bold', 90, 0.2, 'The number on an exercise result'],
  ['Display/Score', 64, 'Bold', 76, 0.2, 'IQ in the large ring, % in the training arc'],
  ['Display/Brain age', 64, 'Light', 76, 0.2, 'Brain age'],
  ['Title/Hero', 34, 'Regular', 41, 0.4, 'How to play, measurement board'],
  ['Title/Page', 32, 'Regular', 39, 0.41, 'Large navigation title'],
  ['Title/Measure', 28, 'Regular', 34, 0.38, 'Cognitive measurement'],
  ['Title/Section', 22, 'Regular', 28, -0.26, 'Sheet titles, headlines, statistics'],
  ['Title/Standing', 22, 'Bold', 28, -0.26, 'Top 21% under the rings'],
  ['Heading/Result label', 20, 'Semibold', 25, -0.45, 'What the result number is'],
  ['Heading/Brain age', 19, 'Medium', 24, -0.45, 'Label under the brain age'],
  ['Heading/Card', 18, 'Regular', 23, -0.44, 'Card headings'],
  ['Heading/Figure', 18, 'Bold', 22, -0.44, 'Tokens and streak in the corners, result badge'],
  ['Body/Row', 17, 'Regular', 22, -0.43, 'System list rows'],
  ['Body/Nav title', 17, 'Medium', 22, -0.43, 'Sheet titles, statistics on a result'],
  ['Body/Time', 17, 'Semibold', 22, -0.43, 'Status bar clock'],
  ['Body/Regular', 15, 'Regular', 20, -0.23, 'Running text'],
  ['Body/Medium', 15, 'Medium', 20, -0.23, 'Row names, player status'],
  ['Body/Bold', 15, 'Bold', 20, -0.23, 'Exercise tile names'],
  ['Button/Regular', 16, 'Medium', 20, 0.16, 'Buttons, 44 pt tall'],
  ['Button/Compact', 14, 'Medium', 18, 0.16, 'Compact buttons, 36 pt tall, and chips'],
  ['Button/Strip', 16, 'Semibold', 20, -0.31, 'Minutes on an unlock card, brain age line'],
  ['Button/Key', 24, 'Semibold', 30, 0.07, 'Number keys in CCT'],
  ['Small/Regular', 13, 'Regular', 18, -0.08, 'Supporting text'],
  ['Small/Medium', 13, 'Medium', 18, -0.08, 'Small labels, segmented control'],
  ['Small/Ring label', 14, 'Semibold', 18, -0.15, 'Ability under a ring'],
  ['Caption/Regular', 12, 'Regular', 16, 0, 'Captions'],
  ['Caption/Medium', 12, 'Medium', 16, 0, 'Badges, playlist count'],
  ['Caption/Bold', 12, 'Bold', 16, 0, 'Difficulty on a tile, bonus badge'],
  ['Caption/Tab', 10, 'Semibold', 12, 0.12, 'Tab bar'],
  ['Ring/Small number', 25, 'Bold', 30, 0.2, 'Score in a small ring'],
  ['Icon/Lettering', 37, 'Semibold', 44, 0, 'Exercise pictures made of letters: 3+4, 123, Abc'],
  ['Docs/Title', 56, 'Regular', 64, 0, 'Titles on these pages only'],
  ['Docs/Heading', 24, 'Regular', 30, 0, 'Headings on these pages only']
];

function shadow(alpha, radius, y, white) {
  const k = white ? 1 : 0;
  return { type: 'DROP_SHADOW', color: { r: k, g: k, b: k, a: alpha }, offset: { x: 0, y: y }, radius: radius, spread: 0, visible: true, blendMode: 'NORMAL' };
}
function blur(radius) { return { type: 'LAYER_BLUR', radius: radius, visible: true }; }
// Figma's blur value is about twice SwiftUI's radius for the same look.
const EFFECTS = [
  ['Blur/Hidden number large', [blur(21.8)], 'An example score, 0.17 of its size'],
  ['Blur/Hidden number small', [blur(8.5)], 'The same on a small ring'],
  ['Blur/Unknown brain age', [blur(15.4)], 'The brain age before a measurement'],
  ['Halo/Card', [blur(32)], 'Travelling light behind the measurement card, at 30%'],
  ['Halo/Button', [blur(14)], 'Travelling light behind the measurement button, at 60%'],
  ['Shadow/Front coin', [shadow(0.35, 4, 1)], 'The standing coin in a pile'],
  ['Glow/Goal reached', [shadow(0.6, 28, 0, true)], 'The arc for a moment when the goal is reached']
];

// ---------------------------------------------------------------- foundations: create

async function pickFonts() {
  const list = await figma.listAvailableFontsAsync();
  const weights = ['Light', 'Regular', 'Medium', 'Semibold', 'Bold'];
  function plain(s) { return s.toLowerCase().replace(/[\s-]/g, ''); }
  function family(name) {
    const found = {};
    list.forEach(function (f) {
      if (f.fontName.family !== name) return;
      weights.forEach(function (w) { if (plain(f.fontName.style) === plain(w)) found[w] = f.fontName; });
    });
    return weights.every(function (w) { return found[w]; }) ? found : null;
  }
  const sf = family('SF Pro') || family('SF Pro Text') || family('SF Pro Display');
  const pick = sf || family('Inter');
  if (!pick) throw new Error('Neither SF Pro nor Inter is available in Figma.');
  onSF = !!sf;
  Object.assign(FONT, pick);
  await Promise.all(weights.map(function (w) { return figma.loadFontAsync(pick[w]); }));
  // New text nodes and styles start in Inter Regular.
  try { await figma.loadFontAsync({ family: 'Inter', style: 'Regular' }); } catch (e) { console.warn('[Cogni] Inter Regular not loaded'); }
}

function makeVariables() {
  colorCollection = figma.variables.createVariableCollection('Color');
  const dark = colorCollection.modes[0].modeId;
  colorCollection.renameMode(dark, 'Dark');
  try {
    lightMode = colorCollection.addMode('Light');
  } catch (e) {
    lightMode = null;
    console.warn('[Cogni] This plan allows one variable mode, so only Dark was made. ' + e.message);
  }
  COLORS.forEach(function (c) {
    const v = figma.variables.createVariable(c[1], colorCollection, 'COLOR');
    v.setValueForMode(dark, rgba(c[2]));
    if (lightMode) v.setValueForMode(lightMode, rgba(c[3]));
    v.description = c[5];
    v.scopes = c[6];
    if (c[4]) v.setVariableCodeSyntax('iOS', c[4]);
    V[c[0]] = v;
  });
  const spacing = figma.variables.createVariableCollection('Spacing');
  spacing.renameMode(spacing.modes[0].modeId, 'Value');
  SPACES.forEach(function (n) {
    const v = figma.variables.createVariable('space/' + n, spacing, 'FLOAT');
    v.setValueForMode(spacing.modes[0].modeId, n);
    v.scopes = ['GAP'];
    SPACE[n] = v;
  });
  const radius = figma.variables.createVariableCollection('Radius');
  radius.renameMode(radius.modes[0].modeId, 'Value');
  RADII.forEach(function (r) {
    const v = figma.variables.createVariable(r[1], radius, 'FLOAT');
    v.setValueForMode(radius.modes[0].modeId, r[0]);
    v.scopes = ['CORNER_RADIUS'];
    v.description = r[2];
    RADIUS[r[0]] = v;
  });
}

function makeStyles() {
  TYPE.forEach(function (t) {
    const s = figma.createTextStyle();
    s.name = t[0];
    s.fontName = FONT[t[2]];
    s.fontSize = t[1];
    const inter = t[1] >= 20 ? -0.02 * t[1] : t[1] >= 15 ? -0.011 * t[1] : 0;
    const ls = { unit: 'PIXELS', value: onSF ? t[4] : Math.round(inter * 100) / 100 };
    s.lineHeight = { unit: 'PIXELS', value: t[3] };
    s.letterSpacing = ls;
    s.description = t[5];
    TS[t[0]] = { style: s, font: FONT[t[2]], size: t[1], lh: t[3], ls: ls };
  });
  EFFECTS.forEach(function (e) {
    const s = figma.createEffectStyle();
    s.name = e[0];
    putEffects(s, e[1]);
    s.description = e[2];
    FX[e[0]] = { style: s, effects: e[1] };
  });
  const grid = figma.createGridStyle();
  grid.name = 'iPhone/2 columns';
  grid.description = 'Page margin 16, gutter 10: exercise tiles.';
  grid.layoutGrids = [{ pattern: 'COLUMNS', alignment: 'STRETCH', gutterSize: 10, count: 2, offset: 16, visible: true, color: { r: 1, g: 0.2, b: 0.2, a: 0.1 } }];
}

// ---------------------------------------------------------------- paint helpers

// 'card' or ['ink', 0.24]
function paint(c) {
  const key = Array.isArray(c) ? c[0] : c;
  const raw = RAW[key];
  if (!raw) throw new Error('Unknown colour ' + key);
  const alpha = (Array.isArray(c) ? c[1] : 1) * raw.a;
  const p = { type: 'SOLID', color: { r: raw.r, g: raw.g, b: raw.b }, opacity: alpha };
  return V[key] ? figma.variables.setBoundVariableForPaint(p, 'color', V[key]) : p;
}

// stops: [position, colour key, alpha]
function gradient(type, transform, stops) {
  return {
    type: type,
    gradientTransform: transform,
    gradientStops: stops.map(function (s) {
      const raw = RAW[s[1]];
      const stop = { position: s[0], color: { r: raw.r, g: raw.g, b: raw.b, a: s.length > 2 ? s[2] : 1 } };
      if (V[s[1]] && s.length < 3) stop.boundVariables = { color: figma.variables.createVariableAlias(V[s[1]]) };
      return stop;
    })
  };
}
const DOWN = [[0, 1, 0], [-1, 0, 1]];
const ACROSS = [[1, 0, 0], [0, 1, 0]];

// A conic gradient that starts at `start` degrees (clockwise from 3 o'clock)
// round the point (cx, cy) of a w x h layer.
function conic(w, h, cx, cy, start, stops) {
  const s = start * Math.PI / 180, cos = Math.cos(s), sin = Math.sin(s), k = 1 / Math.max(w, h, 1);
  return gradient('GRADIENT_ANGULAR', [
    [cos * w * k, sin * h * k, 0.5 - (cos * cx + sin * cy) * k],
    [-sin * w * k, cos * h * k, 0.5 - (-sin * cx + cos * cy) * k]
  ], stops);
}
const GLOW = [[0, 'glow1'], [100 / 360, 'glow1'], [160 / 360, 'glow2'], [215 / 360, 'glow3'], [255 / 360, 'glow4'], [290 / 360, 'glow5'], [330 / 360, 'glow6'], [1, 'glow1']];

// Variables on gradient stops are newer than the rest; fall back to plain colours.
function setPaints(node, field, paints) {
  try {
    node[field] = paints;
  } catch (e) {
    node[field] = paints.map(function (p) {
      if (!p.gradientStops) return p;
      const q = Object.assign({}, p);
      q.gradientStops = p.gradientStops.map(function (s) { return { position: s.position, color: s.color }; });
      return q;
    });
  }
}

// Newer Figma versions name the kind of blur; older ones refuse the extra key.
function putEffects(target, effects) {
  try {
    target.effects = effects;
  } catch (e) {
    target.effects = effects.map(function (x) { return x.type === 'LAYER_BLUR' ? Object.assign({ blurType: 'NORMAL' }, x) : x; });
  }
}

function setEffect(node, name) {
  const fx = FX[name];
  if (!fx) return node;
  putEffects(node, fx.effects);
  pending.push(node.setEffectStyleIdAsync(fx.style.id));
  return node;
}

function bind(node, fields, variable) {
  if (!variable) return;
  fields.forEach(function (f) { node.setBoundVariable(f, variable); });
}

function setRadius(node, r) {
  node.cornerRadius = r;
  if (r >= 8 && r < 999 && 'cornerSmoothing' in node) node.cornerSmoothing = 0.6;
  bind(node, ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'], RADIUS[r]);
}

// ---------------------------------------------------------------- layer helpers

function note(node, more) { want.set(node.id, Object.assign({}, want.get(node.id) || {}, more)); return node; }
/// Place a layer at x, y: absolute inside auto layout, plain otherwise.
function at(node, x, y) { return note(node, { at: [x, y] }); }

function add(parent, child, index) {
  if (!child) return;
  if (index === undefined) parent.appendChild(child); else parent.insertChild(index, child);
  const w = want.get(child.id);
  if (!w) return;
  const auto = parent.layoutMode && parent.layoutMode !== 'NONE';
  if (w.at) {
    if (auto) child.layoutPositioning = 'ABSOLUTE';
    child.x = w.at[0];
    child.y = w.at[1];
    return;
  }
  if (auto && w.w === 'fill') child.layoutSizingHorizontal = 'FILL';
  if (auto && w.h === 'fill') child.layoutSizingVertical = 'FILL';
}

// Options: dir 'V' | 'H', gap, pad (number or [top, right, bottom, left]),
// w / h (number, 'fill' or absent to hug), align, justify, fill, stroke,
// strokeW, radius, clip, opacity, wrap, scroll.
function shape(node, name, o, kids) {
  node.name = name;
  node.fills = o.fill ? [paint(o.fill)] : [];
  node.clipsContent = !!o.clip;
  const auto = !!o.dir;
  if (auto) {
    node.layoutMode = o.dir === 'H' ? 'HORIZONTAL' : 'VERTICAL';
    if (o.wrap) node.layoutWrap = 'WRAP';
    node.primaryAxisAlignItems = o.justify || 'MIN';
    node.counterAxisAlignItems = o.align || 'MIN';
    const gap = o.gap || 0;
    node.itemSpacing = gap;
    if (o.justify !== 'SPACE_BETWEEN') bind(node, ['itemSpacing'], SPACE[gap]);
    if (o.wrap) { node.counterAxisSpacing = gap; bind(node, ['counterAxisSpacing'], SPACE[gap]); }
    const p = Array.isArray(o.pad) ? o.pad : [o.pad || 0, o.pad || 0, o.pad || 0, o.pad || 0];
    ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].forEach(function (f, i) {
      node[f] = p[i];
      bind(node, [f], SPACE[p[i]]);
    });
  }
  // Layers that will fill their parent start at a fixed size, so their own
  // children can fill them before they are placed.
  const w = typeof o.w === 'number' ? o.w : 100, h = typeof o.h === 'number' ? o.h : 100;
  node.resize(w, h);
  if (auto) {
    node.layoutSizingHorizontal = o.w === undefined ? 'HUG' : 'FIXED';
    node.layoutSizingVertical = o.h === undefined ? 'HUG' : 'FIXED';
  }
  if (o.w === 'fill') note(node, { w: 'fill' });
  if (o.h === 'fill') note(node, { h: 'fill' });
  if (o.stroke) {
    node.strokes = [paint(o.stroke)];
    node.strokeWeight = o.strokeW || 1;
    node.strokeAlign = 'INSIDE';
  }
  if (o.radius) setRadius(node, o.radius);
  if (o.opacity !== undefined) node.opacity = o.opacity;
  (kids || []).forEach(function (k) { add(node, k); });
  if (o.scroll) node.overflowDirection = 'VERTICAL';
  return node;
}
function box(name, o, kids) { return shape(figma.createFrame(), name, o, kids); }
function comp(o, kids) { return shape(figma.createComponent(), 'Component', o, kids); }

// o: w ('fill' or number), align, name, fx, opacity
function txt(chars, style, color, o) {
  o = o || {};
  const s = TS[style];
  if (!s) throw new Error('Unknown text style ' + style);
  const t = figma.createText();
  t.fontName = s.font;
  t.fontSize = s.size;
  t.lineHeight = { unit: 'PIXELS', value: s.lh };
  t.letterSpacing = s.ls;
  t.characters = chars;
  t.name = o.name || chars.slice(0, 40);
  t.fills = [paint(color || 'ink')];
  if (o.align) t.textAlignHorizontal = o.align;
  if (o.w !== undefined) {
    t.textAutoResize = 'HEIGHT';
    t.resize(typeof o.w === 'number' ? o.w : 100, t.height);
    if (o.w === 'fill') note(t, { w: 'fill' });
  } else {
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
  }
  if (o.opacity !== undefined) t.opacity = o.opacity;
  if (o.fx) setEffect(t, o.fx);
  pending.push(t.setTextStyleIdAsync(s.style.id));
  return t;
}

function rect(name, w, h, fill, r) {
  const n = figma.createRectangle();
  n.name = name;
  n.resize(w, h);
  n.fills = fill ? [paint(fill)] : [];
  if (r) { if (RADIUS[r]) setRadius(n, r); else n.cornerRadius = r; }
  return n;
}
function ellipse(name, w, h, fill) {
  const n = figma.createEllipse();
  n.name = name;
  n.resize(w, h);
  n.fills = fill ? [paint(fill)] : [];
  return n;
}
function stroke(node, paints, weight, cap) {
  setPaints(node, 'strokes', paints);
  node.strokeWeight = weight;
  node.strokeAlign = 'CENTER';
  if (cap) { node.strokeCap = 'ROUND'; node.strokeJoin = 'ROUND'; }
  return node;
}

// The box round a path made of absolute M, L, C and Z.
function bounds(data) {
  const parts = data.split(' ').filter(Boolean);
  let i = 0, x = 0, y = 0;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  function see(a, c) { b.x0 = Math.min(b.x0, a); b.y0 = Math.min(b.y0, c); b.x1 = Math.max(b.x1, a); b.y1 = Math.max(b.y1, c); }
  while (i < parts.length) {
    const cmd = parts[i++];
    if (cmd === 'Z') continue;
    const n = cmd === 'C' ? 6 : 2, a = parts.slice(i, i + n).map(Number);
    i += n;
    if (cmd === 'C') {
      for (let t = 0; t <= 60; t++) {
        const u = t / 60, v = 1 - u;
        see(v * v * v * x + 3 * v * v * u * a[0] + 3 * v * u * u * a[2] + u * u * u * a[4],
          v * v * v * y + 3 * v * v * u * a[1] + 3 * v * u * u * a[3] + u * u * u * a[5]);
      }
      x = a[4]; y = a[5];
    } else {
      x = a[0]; y = a[1];
      see(x, y);
    }
  }
  return b;
}
function n3(v) { return String(Math.round(v * 1000) / 1000); }
function P() {
  return Array.prototype.map.call(arguments, function (a) { return typeof a === 'number' ? n3(a) : a; }).join(' ');
}
/// A vector from path data in the parent's coordinates.
function vector(name, data, rule) {
  const v = figma.createVector();
  v.name = name;
  v.vectorPaths = [{ windingRule: rule || 'NONZERO', data: data }];
  v.fills = [];
  v.strokes = [];
  const b = bounds(data);
  v.x = b.x0;
  v.y = b.y0;
  return at(v, b.x0, b.y0);
}
function arcPath(cx, cy, r, start, sweep) {
  const steps = Math.max(1, Math.ceil(sweep / 30)), d = sweep / steps * Math.PI / 180, k = 4 / 3 * Math.tan(d / 4) * r;
  let a = start * Math.PI / 180;
  let out = P('M', cx + r * Math.cos(a), cy + r * Math.sin(a));
  for (let i = 0; i < steps; i++) {
    const b = a + d;
    out += ' ' + P('C', cx + r * Math.cos(a) - k * Math.sin(a), cy + r * Math.sin(a) + k * Math.cos(a),
      cx + r * Math.cos(b) + k * Math.sin(b), cy + r * Math.sin(b) - k * Math.cos(b),
      cx + r * Math.cos(b), cy + r * Math.sin(b));
    a = b;
  }
  return out;
}
/// Turn a layer clockwise round its own middle, which goes to (cx, cy).
function turn(node, cx, cy, degrees) {
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = node.width / 2, h = node.height / 2;
  node.relativeTransform = [[c, -s, cx - (c * w - s * h)], [s, c, cy - (s * w + c * h)]];
}

function recolor(root, color) {
  const key = Array.isArray(color) ? color[0] : color, alpha = Array.isArray(color) ? color[1] : 1;
  root.findAll(function (n) { return n.type !== 'FRAME' && n.type !== 'INSTANCE' && n.type !== 'GROUP'; }).forEach(function (n) {
    ['fills', 'strokes'].forEach(function (f) {
      const now = n[f];
      if (!Array.isArray(now) || !now.length) return;
      n[f] = now.map(function (p) {
        return p.type === 'SOLID' ? paint([key, alpha * (p.opacity === undefined ? 1 : p.opacity)]) : p;
      });
    });
  });
  return root;
}
/// Drawn artwork: SVG markup into the layers of a component or frame.
function drawing(target, size, markup, color) {
  const svg = figma.createNodeFromSvg('<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" fill="none" xmlns="http://www.w3.org/2000/svg">' + markup + '</svg>');
  svg.children.slice().forEach(function (k, i) {
    target.appendChild(k);
    k.name = 'Shape ' + (i + 1);
    if ('constraints' in k) k.constraints = { horizontal: 'SCALE', vertical: 'SCALE' };
  });
  if (!svg.removed) svg.remove();
  return recolor(target, color || 'ink');
}

// ---------------------------------------------------------------- component helpers

function own(root, name) {
  const out = [];
  (function walk(n) {
    n.children.forEach(function (k) {
      if (k.name === name) out.push(k);
      if (k.type !== 'INSTANCE' && 'children' in k) walk(k);
    });
  })(root);
  return out;
}
function variantName(v) { return Object.keys(v).map(function (k) { return k + '=' + v[k]; }).join(', '); }

// props: [name, 'TEXT' | 'BOOLEAN' | 'INSTANCE_SWAP', default, layer name]
function wire(name, node, roots, props) {
  const entry = { node: node, props: {}, variants: {}, first: null };
  (props || []).forEach(function (p) {
    const key = node.addComponentProperty(p[0], p[1], p[2]);
    entry.props[p[0]] = key;
    const field = p[1] === 'TEXT' ? 'characters' : p[1] === 'BOOLEAN' ? 'visible' : 'mainComponent';
    let used = 0;
    roots.forEach(function (r) {
      own(r, p[3]).forEach(function (layer) {
        const ref = {};
        ref[field] = key;
        layer.componentPropertyReferences = Object.assign({}, layer.componentPropertyReferences || {}, ref);
        used++;
      });
    });
    if (!used) throw new Error(name + ' has no layer "' + p[3] + '" for ' + p[0]);
  });
  // Nested parts people will want to change show up on the outer instance.
  roots.forEach(function (r) {
    ['Ring', 'Action', 'Price', 'Tokens'].forEach(function (layer) {
      own(r, layer).forEach(function (i) { if (i.type === 'INSTANCE') { try { i.isExposedInstance = true; } catch (e) { console.warn('[Cogni] ' + e.message); } } });
    });
  });
  C[name] = entry;
  return entry;
}

async function defineOne(sec, name, about, node, props) {
  node.name = name;
  node.description = about;
  await flush();
  wire(name, node, [node], props);
  if (sec) show(sec, node, name, about);
  return node;
}

// variants: [[{ Prop: 'Value' }, component], ...]
async function defineSet(sec, name, about, variants, props, o) {
  o = o || {};
  await flush();
  variants.forEach(function (v) { v[1].name = variantName(v[0]); });
  const set = figma.combineAsVariants(variants.map(function (v) { return v[1]; }), figma.currentPage);
  set.name = name;
  set.description = about;
  set.fills = [];
  set.strokes = [{ type: 'SOLID', color: { r: 0.54, g: 0.36, b: 1 } }];
  set.strokeWeight = 1;
  set.dashPattern = [6, 4];
  set.cornerRadius = 12;
  // A strict grid: every row and column lines up, whatever the variants' sizes.
  const gap = o.gap || 24, cols = o.cols || variants.length, xs = [], ys = [];
  variants.forEach(function (v, i) {
    const c = i % cols, r = Math.floor(i / cols);
    xs[c] = Math.max(xs[c] || 0, Math.ceil(v[1].width));
    ys[r] = Math.max(ys[r] || 0, Math.ceil(v[1].height));
  });
  function start(sizes, n) { return sizes.slice(0, n).reduce(function (sum, x) { return sum + x + gap; }, 24); }
  variants.forEach(function (v, i) {
    const c = i % cols, r = Math.floor(i / cols);
    v[1].x = start(xs, c);
    v[1].y = start(ys, r) + (o.align === 'CENTER' ? Math.round((ys[r] - v[1].height) / 2) : 0);
  });
  set.resizeWithoutConstraints(start(xs, xs.length) - gap + 24, start(ys, ys.length) - gap + 24);
  const entry = wire(name, set, variants.map(function (v) { return v[1]; }), props);
  variants.forEach(function (v) { entry.variants[variantName(v[0])] = v[1]; });
  entry.first = variants[0][0];
  if (sec) show(sec, set, name, about);
  return set;
}

function entryOf(name) {
  if (!C[name]) throw new Error('Component "' + name + '" was not made');
  return C[name];
}
function values(entry, props) {
  const out = {};
  Object.keys(props || {}).forEach(function (k) {
    if (!entry.props[k]) throw new Error('No property "' + k + '" on ' + entry.node.name);
    out[entry.props[k]] = props[k];
  });
  return out;
}
/// An instance. variant and props use the plain names; o: name, w, scale, tint, opacity.
function inst(name, variant, props, o) {
  const e = entryOf(name);
  o = o || {};
  let source = e.node;
  if (e.first) {
    const key = variantName(Object.assign({}, e.first, variant || {}));
    source = e.variants[key];
    if (!source) throw new Error(name + ' has no variant ' + key);
  }
  const i = source.createInstance();
  i.name = o.name || name;
  if (props) i.setProperties(values(e, props));
  if (o.scale && o.scale !== 1) i.rescale(o.scale);
  if (o.tint) recolor(i, o.tint);
  if (o.opacity !== undefined) i.opacity = o.opacity;
  if (o.w === 'fill') note(i, { w: 'fill' });
  return i;
}
/// Change an instance that sits inside another one.
function nested(root, layer, name, variant, props) {
  const n = root.findOne(function (x) { return x.name === layer && x.type === 'INSTANCE'; });
  if (!n) throw new Error('No nested "' + layer + '" in ' + root.name);
  n.setProperties(Object.assign({}, variant || {}, values(entryOf(name), props)));
  return root;
}
function icon(name, size, tint, layer) {
  return inst('Icon/' + name, null, null, { scale: size / 24, tint: tint && tint !== 'ink' ? tint : null, name: layer || name });
}
function coin(size, layer) {
  const fine = size >= 22;
  return inst('Token/Coin', { Detail: fine ? 'Full' : 'Simple' }, null, { scale: size / (fine ? 64 : 20), name: layer || 'Token' });
}
function picture(exercise, size) {
  return inst('Exercise/Picture', { Exercise: exercise }, null, { scale: size / 84, name: 'Picture' });
}

// ---------------------------------------------------------------- pages and sections

function solid(v) { return { type: 'SOLID', color: { r: v / 255, g: v / 255, b: v / 255 } }; }

const PAGES = ['Cover', 'Foundations', 'Components', 'Shop', 'My brain', 'Exercises', 'In play and results', 'Settings'];

/// The eight pages. A free team stops at three: then related pages share one.
async function makePages() {
  const made = [];
  const first = figma.currentPage;
  await first.loadAsync();
  if (figma.root.children.length === 1 && first.children.length === 0) made.push(first);
  try {
    while (made.length < PAGES.length) made.push(figma.createPage());
  } catch (e) {
    console.warn('[Cogni] Page limit reached at ' + made.length + '. ' + e.message);
  }
  if (!made.length) made.push(first);
  let groups;
  if (made.length === PAGES.length) groups = PAGES.map(function (p) { return [p]; });
  else if (made.length >= 3) groups = [['Cover'], ['Foundations', 'Components'], PAGES.slice(3)];
  else if (made.length === 2) groups = [['Cover', 'Foundations', 'Components'], PAGES.slice(3)];
  else groups = [PAGES];
  const canvas = {};
  for (let i = 0; i < groups.length; i++) {
    const page = made[i];
    await page.loadAsync();
    if (page !== first || page.children.length === 0) {
      page.name = groups[i].length === 1 ? groups[i][0] : i === groups.length - 1 && groups.length > 1 ? 'Screens' : groups.length === 1 ? 'Cogni' : 'Foundations and components';
      page.backgrounds = [solid(20)];
    }
    page.setPluginData(MARK, '1');
    let base = 0;
    page.children.forEach(function (n) { base = Math.max(base, n.y + n.height + 400); });
    const shared = { page: page, y: base };
    groups[i].forEach(function (p) { canvas[p] = shared; });
  }
  for (let i = groups.length; i < made.length; i++) made[i].remove();
  return canvas;
}

async function goTo(canvas, title, about) {
  await figma.setCurrentPageAsync(canvas.page);
  figma.notify('Cogni: ' + title, { timeout: 1500 });
  const head = box(title + ' header', { dir: 'V', gap: 12, w: 1200 }, [
    txt(title, 'Docs/Title', 'ink'), txt(about, 'Heading/Card', 'muted', { w: 'fill' })
  ]);
  canvas.page.appendChild(head);
  head.x = 0;
  head.y = canvas.y;
  await flush();
  canvas.y += Math.ceil(head.height) + 64;
}

function openSection(canvas, name, max) {
  const node = figma.createSection();
  node.name = name;
  node.fills = [solid(30)];
  canvas.page.appendChild(node);
  return { node: node, canvas: canvas, x: 48, y: 64, row: 0, right: 0, max: max || 2400 };
}
/// Put a layer in a section with its name above it, left to right, then on a new row.
function show(sec, node, title, about) {
  const cap = box('Label: ' + title, { dir: 'V', gap: 2, w: Math.max(240, Math.min(700, Math.round(node.width))) }, [
    txt(title, 'Body/Medium', 'ink', { w: 'fill' }), about ? txt(about, 'Caption/Regular', 'muted', { w: 'fill' }) : null
  ]);
  // Room for a two-line label, so everything in a row starts at one height.
  const top = Math.max(76, Math.ceil(cap.height) + 16);
  const w = Math.max(cap.width, node.width), h = top + node.height;
  if (sec.x > 48 && sec.x + w > sec.max) { sec.x = 48; sec.y += sec.row + 64; sec.row = 0; }
  sec.node.appendChild(cap);
  sec.node.appendChild(node);
  cap.x = sec.x;
  cap.y = sec.y;
  node.x = sec.x;
  node.y = sec.y + top;
  sec.x += Math.ceil(w) + 64;
  sec.right = Math.max(sec.right, sec.x - 16);
  sec.row = Math.max(sec.row, Math.ceil(h));
}
function closeSection(sec) {
  const w = Math.max(400, sec.right), h = sec.y + sec.row + 48;
  sec.node.resizeWithoutConstraints(w, h);
  sec.node.x = 0;
  sec.node.y = sec.canvas.y;
  sec.canvas.y += h + 96;
}
/// A section whose contents fail on their own, so one mistake costs one section.
async function section(canvas, name, max, work) {
  const sec = openSection(canvas, name, max);
  await attempt(name, function () { return work(sec); });
  closeSection(sec);
}

// ---------------------------------------------------------------- artwork

// Simple stand-ins for the SF Symbols the app uses, on a 24 grid.
const LINE = 'stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const ICONS = [
  ['xmark', '<path d="M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5" stroke-width="2.6" ' + LINE + '/>'],
  ['checkmark', '<path d="M4.5 13L9.6 19L19.5 5.5" stroke-width="3" ' + LINE + '/>'],
  ['chevron-right', '<path d="M8.5 4.5L16 12L8.5 19.5" stroke-width="2.6" ' + LINE + '/>'],
  ['chevron-up-down', '<path d="M7.5 9.5L12 5L16.5 9.5M7.5 14.5L12 19L16.5 14.5" stroke-width="2.2" ' + LINE + '/>'],
  ['plus', '<path d="M12 4V20M4 12H20" stroke-width="2.4" ' + LINE + '/>'],
  ['lock', '<rect x="4.5" y="10.5" width="15" height="11" rx="2.6" fill="#FFFFFF"/><path d="M8 11V7.5C8 5.2 9.7 3.5 12 3.5C14.3 3.5 16 5.2 16 7.5V11" stroke-width="2.4" ' + LINE + '/>'],
  ['flame', '<path fill-rule="evenodd" clip-rule="evenodd" d="M11.4 1.6C12.4 5.8 19.6 8 19.6 14.8C19.6 19.4 16.3 22.4 12 22.4C7.700 22.4 4.400 19.400 4.400 15C4.400 12.200 5.700 10 7.300 8.200C7.700 9.900 8.500 10.900 9.700 11.200C9.200 7.600 9.600 4.200 11.400 1.600ZM12 20.6C14 20.6 15.5 19.2 15.5 17.200C15.500 15 13.600 14 13.100 11.900C11.100 13.200 8.500 14.800 8.500 17.300C8.500 19.300 10 20.600 12 20.600Z" fill="#FFFFFF"/>'],
  ['play', '<path d="M6.500 4.500L19.500 12L6.500 19.500Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>'],
  ['play-rectangle', '<path fill-rule="evenodd" clip-rule="evenodd" d="M4 4H20C21.700 4 23 5.300 23 7V17C23 18.700 21.700 20 20 20H4C2.300 20 1 18.700 1 17V7C1 5.300 2.300 4 4 4ZM9.500 7.800V16.200L16.500 12L9.500 7.800Z" fill="#FFFFFF"/>'],
  ['camera', '<path fill-rule="evenodd" clip-rule="evenodd" d="M8.200 3.500H15.800L17.300 6H20C21.700 6 23 7.300 23 9V18C23 19.700 21.700 21 20 21H4C2.300 21 1 19.700 1 18V9C1 7.300 2.300 6 4 6H6.700L8.200 3.500ZM12 8C9 8 6.800 10.200 6.800 13.200C6.800 16.200 9 18.400 12 18.400C15 18.400 17.200 16.200 17.200 13.200C17.200 10.200 15 8 12 8Z" fill="#FFFFFF"/><circle cx="12" cy="13.200" r="3.500" fill="#FFFFFF"/>'],
  ['person-circle', '<circle cx="12" cy="12" r="9.800" stroke-width="1.800" ' + LINE + '/><circle cx="12" cy="9.300" r="3.400" fill="#FFFFFF"/><path d="M5.600 18.200C6.900 15.600 9.200 14.300 12 14.300C14.800 14.300 17.100 15.600 18.400 18.200C16.800 20 14.600 21 12 21C9.400 21 7.200 20 5.600 18.200Z" fill="#FFFFFF"/>'],
  ['grid', '<rect x="2.500" y="2.500" width="8.500" height="8.500" rx="1.800" fill="#FFFFFF"/><rect x="13" y="2.500" width="8.500" height="8.500" rx="1.800" fill="#FFFFFF"/><rect x="2.500" y="13" width="8.500" height="8.500" rx="1.800" fill="#FFFFFF"/><rect x="13" y="13" width="8.500" height="8.500" rx="1.800" fill="#FFFFFF"/>'],
  ['storefront', '<path d="M4.500 2H19.500V4.500H4.500Z" fill="#FFFFFF"/><path d="M4 5.600H20L22.500 10V11C22.500 12.300 21.500 13.300 20.200 13.300C19 13.300 18 12.500 17.500 11.500C17 12.500 16 13.300 14.800 13.300C13.600 13.300 12.500 12.500 12 11.500C11.500 12.500 10.400 13.300 9.200 13.300C8 13.300 7 12.500 6.500 11.500C6 12.500 5 13.300 3.800 13.300C2.500 13.300 1.500 12.300 1.500 11V10Z" fill="#FFFFFF"/><path fill-rule="evenodd" clip-rule="evenodd" d="M3 14.400H21V20.500C21 21.600 20.300 22.300 19.200 22.300H4.800C3.700 22.300 3 21.600 3 20.500ZM5.500 16.200V22.300H9.800V16.200ZM12.300 16.200V19.700H18.300V16.200Z" fill="#FFFFFF"/>'],
  ['brain', '<path fill-rule="evenodd" clip-rule="evenodd" d="M8.600 3.400C10 2.300 11.800 2.400 12.900 3.300C14.500 2.500 16.500 3 17.500 4.500C19.500 4.700 21 6.200 21.200 8.100C22.600 9 23.300 10.500 23 12.100C22.700 13.700 21.500 14.900 20 15.200C19.600 16.100 18.800 16.700 17.900 16.900C18 18.900 17.600 20.600 16.400 21.700L14.400 20.300C14.900 19.200 14.900 18 14.500 17C13 17.500 11.200 17.200 10 16.200C8.200 16.900 6 16.500 4.700 15.200C2.700 15 1.100 13.500 1 11.500C0.900 10 1.600 8.700 2.800 7.900C3 5.900 4.500 4.400 6.500 4.300C7.100 3.800 7.800 3.500 8.600 3.400ZM12.300 4.800C10.800 6.200 10.900 8 12.400 9C13.700 9.900 13.600 11 12.300 11.700L12.900 12.800C15.100 11.700 15.200 9.300 13.300 8C12.300 7.300 12.300 6.500 13.300 5.600ZM4.600 8.300C6.600 8 7.900 8.800 8.300 10.500C8.600 11.900 8 13 6.600 13.700L7.200 14.800C9.200 13.900 10 12.200 9.500 10.200C8.900 7.900 7.100 6.700 4.500 7.100ZM20.300 8.700C18.100 8.900 16.900 10.200 17 12.200C17.100 13.200 16.700 13.900 15.700 14.300L16.200 15.400C17.700 14.800 18.400 13.700 18.200 12.100C18.100 10.700 18.900 10 20.500 9.900Z" fill="#FFFFFF"/>'],
  ['sun', '<circle cx="12" cy="12" r="4.800" fill="#FFFFFF"/><path d="M12 1.500V3.500M12 20.500V22.500M1.500 12H3.500M20.500 12H22.500M4.600 4.600L6 6M18 18L19.400 19.400M19.400 4.600L18 6M6 18L4.600 19.400" stroke-width="2" ' + LINE + '/>'],
  ['star', '<path d="M12 1.800L15 8.900L22.600 9.500L16.800 14.500L18.600 22L12 18L5.400 22L7.200 14.500L1.400 9.500L9 8.900Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="1" stroke-linejoin="round"/>'],
  ['trophy', '<path d="M6.500 2.500H17.500V9.500C17.500 13 15.300 15.500 12 15.500C8.700 15.500 6.500 13 6.500 9.500Z" fill="#FFFFFF"/><path d="M6.500 4.500H2.800C2.800 8.200 4 10.600 7 11M17.500 4.500H21.200C21.200 8.200 20 10.600 17 11" stroke-width="1.800" ' + LINE + '/><path d="M10.800 15H13.200V18.500H10.800Z" fill="#FFFFFF"/><path d="M7.500 18.500H16.500V21.500H7.500Z" fill="#FFFFFF"/>'],
  ['waveform', '<path d="M3 10V14M7.500 7V17M12 3V21M16.500 7V17M21 10V14" stroke-width="1.800" ' + LINE + '/>'],
  ['wifi', '<path d="M1.500 9C7.300 3.400 16.700 3.400 22.500 9M5.300 13C9 9.500 15 9.500 18.700 13" stroke-width="3" ' + LINE + '/><path d="M12 20.500L8.500 16.700C10.500 15 13.500 15 15.500 16.700Z" fill="#FFFFFF"/>'],
  ['cellular', '<rect x="1" y="15" width="4" height="5" rx="1.200" fill="#FFFFFF"/><rect x="7" y="12" width="4" height="8" rx="1.200" fill="#FFFFFF"/><rect x="13" y="8.500" width="4" height="11.500" rx="1.200" fill="#FFFFFF"/><rect x="19" y="5" width="4" height="15" rx="1.200" fill="#FFFFFF"/>'],
  ['battery', '<rect x="1" y="6.500" width="19.500" height="11" rx="3.500" stroke="#FFFFFF" stroke-opacity="0.400" stroke-width="1" fill="none"/><rect x="2.800" y="8.300" width="15.900" height="7.400" rx="2" fill="#FFFFFF"/><path d="M21.800 10.200C22.600 10.500 23 11.200 23 12C23 12.800 22.600 13.500 21.800 13.800Z" fill="#FFFFFF" fill-opacity="0.500"/>']
];

// Exercise pictures on an 84 box; the picture fills 0.74 of it (ExerciseIcon.swift).
function board(side, lit, joined) {
  const node = comp({ w: 84, h: 84 }, []), art = 84 * 0.74, off = (84 - art) / 2;
  const gap = art * (side > 3 ? 0.07 : 0.09), cell = (art - gap * (side - 1)) / side;
  function put(i, on) {
    const r = rect(on ? 'Lit' : 'Square', cell, cell, on ? 'ink' : ['ink', 0.24], cell * 0.26);
    r.constraints = { horizontal: 'SCALE', vertical: 'SCALE' };
    add(node, at(r, off + (i % side) * (cell + gap), off + Math.floor(i / side) * (cell + gap)));
  }
  for (let i = 0; i < side * side; i++) if (lit.indexOf(i) < 0) put(i, false);
  if (joined) {
    const line = vector('Path', lit.map(function (i, k) {
      return P(k ? 'L' : 'M', off + (i % side) * (cell + gap) + cell / 2, off + Math.floor(i / side) * (cell + gap) + cell / 2);
    }).join(' '), 'NONE');
    stroke(line, [paint('ink')], cell * 0.2, true);
    line.constraints = { horizontal: 'SCALE', vertical: 'SCALE' };
    add(node, line);
  }
  lit.forEach(function (i) { put(i, true); });
  return node;
}
function lettering(text) {
  return comp({ dir: 'V', w: 84, h: 84, align: 'CENTER', justify: 'CENTER' }, [txt(text, 'Icon/Lettering', 'ink')]);
}
function drawn(markup) { return drawing(comp({ w: 84, h: 84 }, []), 84, markup); }
function dot(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="2.400" fill="#FFFFFF"/>'; }

const EXERCISES = [
  // name on the tile, difficulty, tags, full name, how to draw it
  ['N-Back', 'Hard', 'Memory, Focus', 'N-Back', function () { return board(3, [5], false); }],
  ['Relational Reasoning', 'Hard', 'Reasoning, Spatial', 'Relational Reasoning (RRT)', function () {
    return drawn('<circle cx="20" cy="25" r="10.500" fill="#FFFFFF"/><circle cx="64" cy="25" r="10.500" fill="#FFFFFF"/><circle cx="42" cy="59" r="10.500" fill="#FFFFFF"/>' +
      dot(35.5, 25) + dot(42, 25) + dot(48.5, 25) + dot(27.8, 38) + dot(31, 43) + dot(34.2, 47.5) + dot(56.2, 38) + dot(53, 43) + dot(49.8, 47.5));
  }],
  ['Cognitive Control Training', 'Hard', 'Focus, Math', 'Cognitive Control Training (CCT)', function () { return lettering('3+4'); }],
  ['Inhibitory Control', 'Medium', 'Focus, Speed', 'Inhibitory Control (ICT)', function () {
    return drawn('<path d="M24.500 46V27M34 44V17M43.500 44V14.500M53 46V20.500" stroke-width="8" ' + LINE + '/><path d="M62 42.500L53.500 57" stroke-width="8.500" ' + LINE + '/><path d="M20.500 42H57V54C57 65 50.500 72.500 40.500 72.500C28.500 72.500 20.500 64 20.500 52Z" fill="#FFFFFF"/>');
  }],
  ['Mental Math', 'Medium', 'Math', 'Mental Math', function () {
    return drawn('<path d="M21.500 17.500V39.500M10.500 28.500H32.500M59.500 12L24.500 70M50.500 57.500H72" stroke-width="5.600" ' + LINE + '/>');
  }],
  ['Sequence Memory', 'Medium', 'Memory, Spatial', 'Sequence Memory', function () { return board(3, [6, 1, 5], true); }],
  ['Grid Memory', 'Easy', 'Memory, Spatial', 'Grid Memory', function () { return board(4, [1, 4, 6, 11, 14], false); }],
  ['Number Recall', 'Medium', 'Memory', 'Number Recall', function () { return lettering('123'); }],
  ['Word Memory', 'Easy', 'Memory, Verbal', 'Word Memory', function () { return lettering('Abc'); }],
  ['Spot the Fallacy', 'Medium', 'Verbal, Reasoning', 'Spot the Fallacy', function () {
    return drawn('<path fill-rule="evenodd" clip-rule="evenodd" d="M22 12H62C68 12 73 17 73 23V49C73 55 68 60 62 60H42L27 73V60H22C16 60 11 55 11 49V23C11 17 16 12 22 12ZM39 21L40 41H44L45 21ZM42 45C40 45 38.500 46.500 38.500 48.500C38.500 50.500 40 52 42 52C44 52 45.500 50.500 45.500 48.500C45.500 46.500 44 45 42 45Z" fill="#FFFFFF"/>');
  }],
  ['Patience', 'Easy', 'Focus, Attention', 'Patience', function () {
    return drawn('<path d="M22 13H62M22 71H62M27.500 13V22C27.500 32 39 36 39 42C39 48 27.500 52 27.500 62V71M56.500 13V22C56.500 32 45 36 45 42C45 48 56.500 52 56.500 62V71" stroke-width="4.600" ' + LINE + '/><path d="M34 66C34 60 40 57 42 54C44 57 50 60 50 66Z" fill="#FFFFFF"/>');
  }]
];
function exercise(name) { return EXERCISES.filter(function (e) { return e[0] === name; })[0]; }

// The hourglass of Token.swift in a w x h box at x, y.
function hourglass(name, x, y, w, h, color) {
  const cap = h * 0.14, r = cap / 2, k = r * 0.5523;
  function bar(top) {
    const l = x, rr = x + w, b = top + cap;
    return P('M', l + r, top, 'L', rr - r, top, 'C', rr - r + k, top, rr, top + r - k, rr, top + r, 'C', rr, b - r + k, rr - r + k, b, rr - r, b,
      'L', l + r, b, 'C', l + r - k, b, l, b - r + k, l, b - r, 'C', l, top + r - k, l + r - k, top, l + r, top, 'Z');
  }
  const inset = w * 0.13, neck = w * 0.07, top = y + cap * 0.7, bottom = y + h - cap * 0.7, mx = x + w / 2, my = y + h / 2;
  const bulbs = P('M', x + inset, top, 'L', x + w - inset, top, 'L', mx + neck, my, 'L', x + w - inset, bottom, 'L', x + inset, bottom, 'L', mx - neck, my, 'Z');
  const v = vector(name, bar(y) + ' ' + bulbs + ' ' + bar(y + h - cap));
  v.fills = [paint(color)];
  return v;
}

function coinArt(size, full) {
  const d = size * 0.9, x = (size - d) / 2;
  const node = comp({ w: size, h: size }, []);
  function ring(name, inset, color, weight) {
    const e = ellipse(name, d - inset * 2, d - inset * 2, null);
    stroke(e, [paint(color)], weight);
    add(node, at(e, x + inset, inset));
  }
  add(node, at(ellipse('Edge', d, d, 'goldEdge'), x, size * 0.1));
  const face = ellipse('Face', d, d, null);
  setPaints(face, 'fills', [gradient('GRADIENT_LINEAR', DOWN, [[0, 'goldLight'], [0.5, 'gold'], [1, 'goldDeep']])]);
  add(node, at(face, x, 0));
  const hw = d * 0.33, hh = d * 0.46, hx = size / 2 - hw / 2, hy = d / 2 - hh / 2;
  if (full) {
    ring('Rim, lit', d * 0.03, ['shine', 0.9], d * 0.03);
    ring('Rim, groove', d * 0.115, 'groove', d * 0.028);
    add(node, hourglass('Hourglass, lit lip', hx, hy + d * 0.022, hw, hh, ['shine', 0.85]));
  }
  add(node, hourglass('Hourglass', hx, hy, hw, hh, 'goldMark'));
  if (full) {
    const glint = rect('Glint', d * 0.3, d * 0.075, null, d * 0.0375);
    glint.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 0.5 }];
    putEffects(glint, [blur(Math.max(0.5, d * 0.03))]);
    node.appendChild(glint);
    turn(glint, size / 2 - d * 0.2, d / 2 - d * 0.24, -38);
  }
  node.children.forEach(function (k) { k.constraints = { horizontal: 'SCALE', vertical: 'SCALE' }; });
  return node;
}

// TokenPile in Token.swift: stacks of lying coins, one standing in front.
function pileArt(level, w, h) {
  const stacks = [[[0.63, 0.80, 2]], [[0.66, 0.72, 4], [0.30, 0.80, 3]], [[0.50, 0.68, 5], [0.24, 0.80, 3], [0.77, 0.80, 4]]][level];
  const width = level === 0 ? Math.min(w * 0.5, h * 0.62) : Math.min(w * 0.42, h * 0.52);
  const node = comp({ w: w, h: h }, []);
  stacks.forEach(function (s, si) {
    for (let i = 0; i < s[2]; i++) {
      const cx = s[0] * w + [0, 1, -1, 0.6, -0.5, 0.8][i % 6] * width * 0.022;
      const bottom = s[1] * h - i * width * 0.15, tall = width * 0.44, edge = width * 0.15;
      const x0 = cx - width / 2, x1 = cx + width / 2, top = bottom - edge - tall, mid = top + tall / 2;
      const kx = width / 2 * 0.5523, ky = tall / 2 * 0.5523, low = mid + edge;
      const label = 'Stack ' + (si + 1) + ' coin ' + (i + 1);
      const side = vector(label + ' side', P('M', x0, mid, 'L', x0, low, 'C', x0, low + ky, cx - kx, low + tall / 2, cx, low + tall / 2,
        'C', cx + kx, low + tall / 2, x1, low + ky, x1, low, 'L', x1, mid, 'Z'));
      setPaints(side, 'fills', [gradient('GRADIENT_LINEAR', ACROSS, [[0, 'goldEdge'], [0.5, 'goldDeep'], [1, 'goldEdge']])]);
      add(node, side);
      const face = ellipse(label + ' face', width, tall, null);
      setPaints(face, 'fills', [gradient('GRADIENT_LINEAR', DOWN, [[0, 'goldLight'], [1, 'gold']])]);
      stroke(face, [paint(['shine', 0.9])], width * 0.025);
      add(node, at(face, x0, top));
      const inner = ellipse(label + ' groove', width * 0.76, tall * 0.74, null);
      stroke(inner, [paint('groove')], width * 0.022);
      add(node, at(inner, x0 + width * 0.12, top + tall * 0.13));
    }
  });
  const front = coin(Math.max(22, width), 'Front coin');
  setEffect(front, 'Shadow/Front coin');
  node.appendChild(front);
  turn(front, w * (level === 0 ? 0.38 : 0.49), h * 0.93 - width / 2, -9);
  return node;
}

// ---------------------------------------------------------------- score rings

// How full a ring is: the share of people the score beats (RingFill). The set
// has these steps; a screen uses the nearest one.
const FILLS = [['Red', 5], ['Red', 15], ['Yellow', 40], ['Yellow', 55], ['Yellow', 65], ['Yellow', 75], ['Green', 80], ['Green', 85], ['Green', 90], ['Green', 97]];
const TONE = { Red: 'low', Yellow: 'mid', Green: 'high' };

function ringFor(score) {
  const tone = score >= 110 ? 'Green' : score >= 90 ? 'Yellow' : 'Red';
  const z = (score - 100) / 15, x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  const share = 50 * (1 + (z < 0 ? -erf : erf));
  const best = FILLS.filter(function (f) { return f[0] === tone; }).sort(function (a, b) { return Math.abs(a[1] - share) - Math.abs(b[1] - share); })[0];
  return { Tone: tone, Fill: best[1] + '%' };
}
function ringArt(large, tone, fill, hidden) {
  const d = large ? 188 : 84, w = large ? 15 : 9, c = d / 2, r = (d - w) / 2;
  const track = ellipse('Track', r * 2, r * 2, null);
  stroke(track, [paint('raised')], w);
  const arc = vector('Arc', arcPath(c, c, r, -90, 360 * fill / 100), 'NONE');
  stroke(arc, [paint(TONE[tone])], w, true);
  return comp({ dir: 'V', w: d, h: d, align: 'CENTER', justify: 'CENTER' }, [
    at(track, w / 2, w / 2), arc,
    txt(large ? '112' : '104', large ? 'Display/Score' : 'Ring/Small number', 'ink', { name: 'Number', align: 'CENTER', fx: hidden ? (large ? 'Blur/Hidden number large' : 'Blur/Hidden number small') : null }),
    large ? txt('IQ', 'Button/Strip', 'muted', { name: 'Caption' }) : null
  ]);
}
function ring(large, score, hidden, o) {
  o = o || {};
  return inst('Score/Ring', Object.assign({ Size: large ? 'Large' : 'Small' }, ringFor(score), { Hidden: hidden ? 'Yes' : 'No' }), { Number: String(score) },
    { scale: o.scale, name: o.name || (large ? 'IQ ring' : 'Ring') });
}
function ability(word, score, hidden, scale) {
  const i = inst('Score/Ability', null, { Ability: word }, { name: word });
  nested(i, 'Ring', 'Score/Ring', Object.assign({ Size: 'Small' }, ringFor(score), { Hidden: hidden ? 'Yes' : 'No' }), { Number: String(score) });
  if (scale && scale !== 1) i.rescale(scale);
  return i;
}
const ABILITIES = ['Verbal', 'Logic', 'Spatial', 'Numbers', 'Memory', 'Speed'];
/// The six abilities, three to a row.
function abilities(scores, hidden, scale, gapX, gapY) {
  function row(from) {
    return box('Row', { dir: 'H', gap: gapX }, [0, 1, 2].map(function (i) { return ability(ABILITIES[from + i], scores[from + i], hidden, scale); }));
  }
  return box('Abilities', { dir: 'V', gap: gapY, align: 'CENTER' }, [row(0), row(3)]);
}

// ---------------------------------------------------------------- travelling light

/// Halo, surface and lit edge behind a finished component's contents.
function glow(node, o) {
  const w = node.width, h = node.height;
  const light = conic(w, h, w / 2, h / 2, o.start, GLOW);
  function layer(name, grow) {
    const r = rect(name, w + grow * 2, h + grow * 2, null, o.radius);
    r.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' };
    return at(r, -grow, -grow);
  }
  const halo = layer('Halo', o.grow || 0);
  setPaints(halo, 'fills', [light]);
  halo.opacity = o.haloOpacity;
  setEffect(halo, o.halo);
  add(node, halo, 0);
  const surface = layer('Surface', 0);
  surface.fills = [paint(o.fill)];
  setPaints(surface, 'strokes', [light]);
  surface.strokeWeight = 1.5;
  surface.strokeAlign = 'INSIDE';
  add(node, surface, 1);
  return node;
}

// ---------------------------------------------------------------- training arc

function arcArt(percent) {
  // Radius 130 to the middle of a 24 pt stroke, ends 6 degrees below the centre line.
  const cx = 154, cy = 142, r = 130, dip = 6, start = 180 - dip, sweep = (180 + 2 * dip) * percent / 100;
  const done = percent >= 100, begun = percent > 0;
  const track = vector('Track', arcPath(cx, cy, r, start, 180 + 2 * dip), 'NONE');
  stroke(track, [paint('raised')], 24, true);
  let bar = null;
  if (begun) {
    bar = vector('Progress', arcPath(cx, cy, r, start, sweep), 'NONE');
    const lead = 12;    // the gradient starts before the round cap, so its seam is never seen
    stroke(bar, [conic(bar.width, bar.height, cx - bar.x, cy - bar.y, start - lead, [
      [0, 'switch'], [lead / 360, 'switch'], [(lead + sweep) / 360, 'accent'], [(lead + sweep + 10) / 360, 'accent'], [1, 'accent']
    ])], 24, true);
  }
  const badgeY = 142 + 118 * Math.sin(dip * Math.PI / 180) + 12 + 8;
  const tick = box('Started', { dir: 'H', w: 28, h: 28, align: 'CENTER', justify: 'CENTER', radius: 999, fill: begun ? 'switch' : 'raised' }, [icon('checkmark', 13, begun ? 'onAccent' : 'faint')]);
  const bonus = box('Bonus', { dir: 'H', h: 28, gap: 4, pad: [0, 9, 0, 9], align: 'CENTER', radius: 999, fill: done ? 'accent' : 'raised' }, [
    txt('+400', 'Caption/Bold', done ? 'onAccent' : 'muted', { name: 'Bonus amount' }), coin(13)
  ]);
  if (!done) own(bonus, 'Token')[0].opacity = 0.6;
  const middle = box('Middle', { dir: 'V', w: 200, gap: 4, align: 'CENTER' }, [
    txt(percent + '%', 'Display/Score', 'ink', { name: 'Percent' }),
    txt(done ? 'Daily goal reached' : "Today's training", 'Body/Regular', 'muted', { name: 'Caption' })
  ]);
  return comp({ w: 308, h: 203 }, [
    track, bar, at(tick, cx - 117.4 - 6 - 14, badgeY), at(bonus, cx + 117.4 + 12 - 33, badgeY), at(middle, cx - 100, 82)
  ]);
}

// ---------------------------------------------------------------- components page

function row(kids, o) { return comp(Object.assign({ dir: 'H', w: 342, gap: 12, align: 'CENTER', pad: [9, 0, 9, 0] }, o || {}), kids); }
function spacer() { return box('Spacer', { dir: 'H', w: 'fill', h: 1 }, []); }
function divider(inset) {
  const line = box('Line', { dir: 'H', w: 'fill', h: 1, fill: 'line' }, []);
  return box('Divider', { dir: 'V', w: 'fill', pad: [0, 0, 0, inset || 0] }, [line]);
}
function stack(name, gap, kids, o) { return box(name, Object.assign({ dir: 'V', gap: gap, w: 'fill' }, o || {}), kids); }

async function buildIcons(canvas) {
  await section(canvas, 'Icons', 1800, async function (sec) {
    const wrap = box('Icons', { dir: 'H', wrap: true, gap: 24, w: 1000 }, []);
    for (let i = 0; i < ICONS.length; i++) {
      const c = ICONS[i], node = drawing(comp({ w: 24, h: 24 }, []), 24, c[1]);
      await defineOne(null, 'Icon/' + c[0], 'Stand-in for the SF Symbol the app uses. Replace with the real symbol in handoff.', node);
      wrap.appendChild(node);
    }
    show(sec, wrap, 'Icon', 'Simple vector stand-ins on a 24 grid. Colour comes from Text/Ink.');
    await defineSet(sec, 'Exercise/Picture', 'ExerciseIcon.swift. One plain picture per exercise, 84 box, the picture fills three quarters. Used at 84 on tiles, 60 on sheets, 28 to 30 in rows.',
      EXERCISES.map(function (e) { return [{ Exercise: e[0] }, e[4]()]; }).concat([[{ Exercise: 'Daily detox' }, drawing(comp({ w: 84, h: 84 }, []), 84,
        '<circle cx="42" cy="42" r="15" fill="#FFFFFF"/><path d="M42 11.500V17.500M42 66.500V72.500M11.500 42H17.500M66.500 42H72.500M20.500 20.500L24.700 24.700M59.300 59.300L63.500 63.500M63.500 20.500L59.300 24.700M24.700 59.300L20.500 63.500" stroke-width="5.500" ' + LINE + '/>')]]),
      null, { cols: 6 });
  });
}

async function buildTokens(canvas) {
  await section(canvas, 'Token', 2000, async function (sec) {
    await defineSet(sec, 'Token/Coin', 'Token.swift. The currency. Full from 22 pt up; Simple below that, without rim and glint.', [
      [{ Detail: 'Full' }, coinArt(64, true)], [{ Detail: 'Simple' }, coinArt(20, false)]], null, { align: 'CENTER' });
    function amount(size, style, coinSize, gap) {
      return comp({ dir: 'H', gap: gap, align: 'CENTER' }, [coin(coinSize), txt('300', style, 'ink', { name: 'Amount' })]);
    }
    await defineSet(sec, 'Token/Amount', 'Every amount is the coin plus the number, never a bare number.', [
      [{ Size: 'Card' }, amount(15, 'Body/Medium', 16, 5)], [{ Size: 'Result' }, amount(16, 'Button/Regular', 17, 5)], [{ Size: 'Corner' }, amount(18, 'Heading/Figure', 22, 6)]],
      [['Amount', 'TEXT', '300', 'Amount']], { align: 'CENTER' });
    const piles = [];
    [['Regular', 66], ['Picked', 78]].forEach(function (s) {
      ['Few', 'Some', 'Lots'].forEach(function (l, i) { piles.push([{ Level: l, Size: s[0] }, pileArt(i, 104.7, s[1])]); });
    });
    await defineSet(sec, 'Token/Pile', 'TokenPile in Token.swift. More minutes, more coins. Picked is the taller pile on a picked card.', piles, null, { cols: 3 });
  });
}

function buttonArt(kind, state, size) {
  const small = size === 'Compact', pressed = state === 'Pressed';
  const ink = kind === 'Primary' ? 'onAccent' : 'ink';
  const fill = kind === 'Primary' ? (pressed ? 'accentDeep' : 'accent') : kind === 'Quiet' ? (pressed ? 'line' : 'raised') : null;
  const mark = small ? null : coin(20);
  if (mark) mark.visible = false;
  const node = comp({ dir: 'H', h: small ? 36 : kind === 'Glow' ? 50 : 44, gap: 8, pad: small ? [0, 14, 0, 14] : [0, 24, 0, 24], align: 'CENTER', justify: 'CENTER', radius: 10, fill: fill }, [
    mark, txt('Label', small ? 'Button/Compact' : 'Button/Regular', ink, { name: 'Label' })
  ]);
  if (kind === 'Glow') glow(node, { radius: 10, start: 20, halo: 'Halo/Button', haloOpacity: 0.6, grow: 2, fill: pressed ? 'line' : 'card' });
  if (state === 'Disabled') node.opacity = 0.4;
  return node;
}

async function buildControls(canvas) {
  await section(canvas, 'Controls', 1700, async function (sec) {
    const list = [];
    ['Primary', 'Quiet', 'Glow'].forEach(function (k) {
      ['Default', 'Pressed', 'Disabled'].forEach(function (s) { list.push([{ Kind: k, State: s, Size: 'Regular' }, buttonArt(k, s, 'Regular')]); });
    });
    ['Primary', 'Quiet'].forEach(function (k) {
      ['Default', 'Pressed', 'Disabled'].forEach(function (s) { list.push([{ Kind: k, State: s, Size: 'Compact' }, buttonArt(k, s, 'Compact')]); });
    });
    await defineSet(sec, 'Button', 'Theme.swift. One Primary per screen. Quiet for everything else. Glow only for the measurement.', list,
      [['Label', 'TEXT', 'Label', 'Label'], ['Show token', 'BOOLEAN', false, 'Token']], { cols: 3, align: 'CENTER', gap: 32 });
    function chip(fill, ink) { return comp({ dir: 'H', h: 32, pad: [0, 12, 0, 12], align: 'CENTER', radius: 8, fill: fill }, [txt('Memory', 'Button/Compact', ink, { name: 'Label' })]); }
    await defineSet(sec, 'Chip/Category', 'ChipButtonStyle. One line that scrolls sideways.', [
      [{ State: 'Default' }, chip('card', 'muted')], [{ State: 'Selected' }, chip('accent', 'onAccent')], [{ State: 'Pressed' }, chip('raised', 'muted')]], [['Label', 'TEXT', 'Memory', 'Label']]);
    const segs = [];
    function segmented(kind, count, on) {
      const glass = kind === 'Glass', names = count === 2 ? ['First', 'Second'] : ['First', 'Second', 'Third', 'Fourth'], kids = [];
      names.forEach(function (n, i) {
        kids.push(box('Segment ' + (i + 1), { dir: 'H', w: 'fill', h: 'fill', align: 'CENTER', justify: 'CENTER', radius: 999, fill: i + 1 === on ? (glass ? 'glassThumb' : 'segThumb') : null }, [
          txt(n, glass ? 'Body/Medium' : 'Small/Medium', 'ink', { name: n })]));
      });
      return comp({ dir: 'H', w: glass ? 216 : count === 2 ? 370 : 334, h: glass ? 47 : 32, pad: glass ? 4 : 2, radius: 999, fill: glass ? 'glass' : 'segTrack', stroke: glass ? 'glassLine' : null }, kids);
    }
    [1, 2].forEach(function (i) { segs.push([{ Style: 'Plain', Segments: 2, Selected: i }, segmented('Plain', 2, i)]); });
    [1, 2].forEach(function (i) { segs.push([{ Style: 'Glass', Segments: 2, Selected: i }, segmented('Glass', 2, i)]); });
    [1, 2, 3, 4].forEach(function (i) { segs.push([{ Style: 'Plain', Segments: 4, Selected: i }, segmented('Plain', 4, i)]); });
    await defineSet(sec, 'Segmented control', 'The system control. Glass is the page switch in the navigation bar.', segs, [
      ['First', 'TEXT', 'First', 'First'], ['Second', 'TEXT', 'Second', 'Second'], ['Third', 'TEXT', 'Third', 'Third'], ['Fourth', 'TEXT', 'Fourth', 'Fourth']], { cols: 2 });
    function toggle(on) {
      return comp({ dir: 'H', w: 63, h: 28, pad: 2, align: 'CENTER', justify: on ? 'MAX' : 'MIN', radius: 999, fill: on ? 'switch' : 'line' }, [
        (function () { const k = rect('Knob', 38, 24, null, 999); k.fills = [solid(255)]; return k; })()]);
    }
    await defineSet(sec, 'Switch', 'The system switch, tinted Action/Switch when on.', [[{ On: 'Yes' }, toggle(true)], [{ On: 'No' }, toggle(false)]]);
    function badge(fill, ink) { return comp({ dir: 'H', pad: [4, 8, 4, 8], radius: 6, fill: fill }, [txt('Best 480', 'Caption/Medium', ink, { name: 'Label' })]); }
    await defineSet(sec, 'Badge/Small', 'Pill in Theme.swift. Only for an exception the user must notice.', [[{ Style: 'Quiet' }, badge('raised', 'ink')], [{ Style: 'Filled' }, badge('accent', 'onAccent')]], [['Label', 'TEXT', 'Best 480', 'Label']]);
    function result(record) {
      const black = txt(record ? 'New personal best' : 'First result', 'Heading/Figure', 'onAccent', { name: 'Label' });
      const mark = icon(record ? 'trophy' : 'star', 20, 'onAccent', 'Mark');
      if (record) { black.fills = [solid(0)]; recolorRaw(mark, 0); }
      return comp({ dir: 'H', h: 46, gap: 10, pad: [0, 20, 0, 20], align: 'CENTER', radius: 999, fill: record ? 'gold' : 'accent' }, [mark, black]);
    }
    await defineSet(sec, 'Badge/Result', 'BestBadge. Springs in from 0.4 (response 0.5, damping 0.55, 0.35 s delay), then one glint crosses it.', [
      [{ Kind: 'First result' }, result(false)], [{ Kind: 'New best' }, result(true)]]);
  });
}
function recolorRaw(root, v) {
  root.findAll(function (n) { return n.type === 'VECTOR' || n.type === 'ELLIPSE' || n.type === 'RECTANGLE'; }).forEach(function (n) {
    if (Array.isArray(n.fills) && n.fills.length) n.fills = [solid(v)];
    if (Array.isArray(n.strokes) && n.strokes.length) n.strokes = [solid(v)];
  });
}

function unlockArt(state, minutes, price, level) {
  const picked = state === 'Picked', poor = state === 'Unaffordable';
  const amount = inst('Token/Amount', { Size: 'Card' }, { Amount: price }, { name: 'Price', opacity: poor ? 0.45 : 1 });
  return comp({ dir: 'V', w: 117, radius: 16, fill: 'card', clip: true, align: 'CENTER' }, [
    box('Goods', { dir: 'V', w: 'fill', pad: [8, 6, 8, 6], gap: 3, align: 'CENTER' }, [
      inst('Token/Pile', { Level: level, Size: picked ? 'Picked' : 'Regular' }, null, { name: 'Pile' }), amount]),
    box('Strip', { dir: 'H', w: 'fill', h: picked ? 38 : 34, align: 'CENTER', justify: 'CENTER', fill: picked ? 'accent' : 'raised' }, [
      txt(minutes + ' min', 'Button/Strip', picked ? 'onAccent' : poor ? 'faint' : 'ink', { name: 'Minutes' })])
  ]);
}
function cornerArt(today) {
  return comp({ dir: 'H', w: 370, pad: [0, 4, 0, 4], justify: 'SPACE_BETWEEN', align: 'CENTER' }, [
    inst('Token/Amount', { Size: 'Corner' }, { Amount: '1,700' }, { name: 'Tokens' }),
    box('Streak', { dir: 'H', gap: 5, align: 'CENTER' }, [icon('flame', 22, today ? 'gold' : 'faint', 'Flame'), txt('6', 'Heading/Figure', 'ink', { name: 'Days' })])
  ]);
}
function appArt(symbol, locked) {
  const tile = box('App', { dir: 'V', w: 42, h: 42, radius: 10, clip: true, align: 'CENTER', justify: 'CENTER', fill: ['switch', 0.6] }, [icon(symbol, 21)]);
  if (locked) add(tile, at(rect('Darken', 42, 42, 'scrim'), 0, 0));
  const node = comp({ w: 42, h: 42 }, [at(tile, 0, 0)]);
  if (locked) {
    const lock = box('Lock', { dir: 'V', w: 18, h: 18, radius: 999, align: 'CENTER', justify: 'CENTER', fill: 'accent', stroke: 'card', strokeW: 2 }, [icon('lock', 10, 'onAccent')]);
    lock.strokeAlign = 'OUTSIDE';
    add(node, at(lock, 29, 29));
  }
  return node;
}

async function buildShopParts(canvas) {
  await section(canvas, 'Shop', 2000, async function (sec) {
    await defineSet(sec, 'Shop/Training arc', "TrainingArc.swift. Today's training against the daily goal. The filled bar runs from Action/Switch to Action/Accent over its own length.", [
      [{ Progress: '0%' }, arcArt(0)], [{ Progress: '17%' }, arcArt(17)], [{ Progress: '100%' }, arcArt(100)]], [['Bonus', 'TEXT', '+400', 'Bonus amount']]);
    await defineSet(sec, 'Shop/Corner figures', 'Tokens left, day streak right. The flame is gold once you have trained today.', [
      [{ 'Trained today': 'Yes' }, cornerArt(true)], [{ 'Trained today': 'No' }, cornerArt(false)]], [['Days', 'TEXT', '6', 'Days']], { cols: 1 });
    const cards = [];
    [['Default'], ['Picked'], ['Unaffordable']].forEach(function (s) {
      [['5', '100', 'Few'], ['15', '300', 'Some'], ['60', '1,200', 'Lots']].forEach(function (m) { cards.push([{ State: s[0], Minutes: m[0] }, unlockArt(s[0], m[0], m[1], m[2])]); });
    });
    await defineSet(sec, 'Shop/Unlock card', 'Nothing is picked at first. A tap picks a card, a second tap lets go. The piles stay bright when the balance is too low.', cards, null, { cols: 3, align: 'CENTER' });
    await defineSet(sec, 'Shop/Locked app', "The chosen apps' own icons, darkened with a lock while blocked. iOS draws the real icons.", [
      [{ App: 'Video', State: 'Locked' }, appArt('play-rectangle', true)], [{ App: 'Video', State: 'Unlocked' }, appArt('play-rectangle', false)],
      [{ App: 'Camera', State: 'Locked' }, appArt('camera', true)], [{ App: 'Camera', State: 'Unlocked' }, appArt('camera', false)]], null, { cols: 2 });
    function lockCard(state) {
      const t = { Locked: ['2 apps locked', '180 of 180 min left to unlock today', 'Edit'], Unlocked: ['Unlocked', '14:32', 'Lock now'], Empty: ['No apps locked yet', 'Pick your distractions', 'Choose apps'] }[state];
      const head = box('Status', { dir: 'H', w: 'fill', gap: 10, align: 'CENTER' }, [
        state === 'Empty' ? box('Lock', { dir: 'V', w: 30, h: 30, radius: 999, align: 'CENTER', justify: 'CENTER', fill: 'raised' }, [icon('lock', 15)]) : null,
        box('Words', { dir: 'V', w: 'fill', gap: 0 }, [txt(t[0], 'Body/Medium', 'ink', { name: 'Title', w: 'fill' }), txt(t[1], 'Caption/Regular', 'muted', { name: 'Detail', w: 'fill' })]),
        inst('Button', { Kind: 'Quiet', Size: 'Compact' }, { Label: t[2] }, { name: 'Action' })]);
      const apps = state === 'Empty' ? null : box('Apps', { dir: 'H', gap: 10 }, ['Video', 'Camera'].map(function (a) { return inst('Shop/Locked app', { App: a, State: state }, null, { name: a }); }));
      return comp({ dir: 'V', w: 370, gap: 14, pad: 14, radius: 16, fill: 'card' }, [head, apps]);
    }
    await defineSet(sec, 'Shop/Locked apps card', 'What is locked, or the unlock that is running, or the setup.', [
      [{ State: 'Locked' }, lockCard('Locked')], [{ State: 'Unlocked' }, lockCard('Unlocked')], [{ State: 'Empty' }, lockCard('Empty')]],
      [['Title', 'TEXT', '2 apps locked', 'Title'], ['Detail', 'TEXT', '180 of 180 min left to unlock today', 'Detail']], { cols: 3 });
  });
}

async function buildScoreParts(canvas) {
  await section(canvas, 'Scores', 2200, async function (sec) {
    const rings = [];
    [true, false].forEach(function (large) {
      [false, true].forEach(function (hidden) {
        FILLS.forEach(function (f) { rings.push([{ Size: large ? 'Large' : 'Small', Tone: f[0], Fill: f[1] + '%', Hidden: hidden ? 'Yes' : 'No' }, ringArt(large, f[0], f[1], hidden)]); });
      });
    });
    await defineSet(sec, 'Score/Ring', 'ScoreRing in ResultOverview.swift. As full as the share of people the score beats. Green from 110, yellow 90 to 109, red below. Pick the nearest Fill.', rings, [['Number', 'TEXT', '112', 'Number']], { cols: 10 });
    await defineOne(sec, 'Score/Ability', 'A small ring with its ability. Change the score on the nested ring.', comp({ dir: 'V', w: 96, gap: 8, align: 'CENTER' }, [
      inst('Score/Ring', { Size: 'Small', Tone: 'Yellow', Fill: '65%', Hidden: 'No' }, { Number: '104' }, { name: 'Ring' }), txt('Verbal', 'Small/Ring label', ['ink', 0.82], { name: 'Ability' })]), [['Ability', 'TEXT', 'Verbal', 'Ability']]);
    function progress(f) {
      const track = ellipse('Track', 42, 42, null), kids = [];
      stroke(track, [paint('line')], 4);
      kids.push(at(track, 2, 2));
      if (f) { const a = vector('Arc', arcPath(23, 23, 21, -90, 360 * f / 100), 'NONE'); stroke(a, [paint('accent')], 4, true); kids.push(a); }
      kids.push(txt(f + '%', 'Caption/Medium', 'ink', { name: 'Percent' }));
      return comp({ dir: 'V', w: 46, h: 46, align: 'CENTER', justify: 'CENTER' }, kids);
    }
    await defineSet(sec, 'Score/Progress ring', 'How many of the six subtests are done.', [[{ Done: '0 of 6' }, progress(0)], [{ Done: '2 of 6' }, progress(33)], [{ Done: '4 of 6' }, progress(67)], [{ Done: '6 of 6' }, progress(99.9)]].map(function (v, i) {
      if (i === 3) own(v[1], 'Percent')[0].characters = '100%';
      return v;
    }));
  });
}

function tileArt(level) {
  const color = { Easy: 'high', Medium: 'mid', Hard: 'low' }[level];
  const mark = level === 'Locked' ? icon('lock', 14, 'muted', 'Locked') : txt(level, 'Caption/Bold', color, { name: 'Difficulty' });
  // A corner holder of a fixed width keeps the word on the right edge.
  const corner = box('Corner', { dir: 'H', w: 80, justify: 'MAX' }, [mark]);
  return comp({ dir: 'V', w: 180, radius: 16, fill: 'card', clip: true }, [
    box('Art', { dir: 'V', w: 'fill', h: 112, align: 'CENTER', justify: 'CENTER' }, [picture('N-Back', 84)]),
    box('Strip', { dir: 'V', w: 'fill', h: 50, pad: [0, 8, 0, 8], align: 'CENTER', justify: 'CENTER', fill: 'raised' }, [txt('N-Back', 'Body/Bold', 'ink', { name: 'Name', align: 'CENTER', w: 'fill' })]),
    at(corner, 88, 11)
  ]);
}

async function buildListParts(canvas) {
  await section(canvas, 'Exercises and lists', 2000, async function (sec) {
    const first = C['Exercise/Picture'].variants['Exercise=N-Back'].id;
    await defineSet(sec, 'Exercise/Tile', 'ExerciseCard. Two to a row. Difficulty in the corner, bold name on the strip.', ['Easy', 'Medium', 'Hard', 'Locked'].map(function (l) { return [{ Difficulty: l }, tileArt(l)]; }),
      [['Name', 'TEXT', 'N-Back', 'Name'], ['Picture', 'INSTANCE_SWAP', first, 'Picture']]);
    function names(a, b) { return box('Words', { dir: 'V', w: 'fill', gap: 0 }, [txt(a, 'Body/Medium', 'ink', { name: 'Name', w: 'fill' }), txt(b, 'Caption/Regular', 'muted', { name: 'Detail', w: 'fill' })]); }
    function exerciseRow(end) {
      return row([picture('N-Back', 30), names('N-Back', 'Memory'),
        end === 'Play' ? icon('play', 12, 'muted', 'Play') : end === 'Add' ? icon('plus', 16, 'muted', 'Add') :
          end === 'Trend' ? trend() : end === 'Length' ? txt('60 trials', 'Body/Regular', 'muted', { name: 'Length' }) : null]);
    }
    function trend() {
      const v = [3, 5, 4, 9, 8, 13, 15, 14, 20], step = 64 / (v.length - 1);
      const line = vector('Line', v.map(function (y, i) { return P(i ? 'L' : 'M', i * step, 22 - y); }).join(' '), 'NONE');
      stroke(line, [paint('accent')], 1.5, true);
      return box('Trend', { w: 64, h: 24 }, [line]);
    }
    await defineSet(sec, 'Row/Exercise', 'An exercise in a list: first exercises, playlist blocks, progress.', ['Play', 'Length', 'Trend', 'Add', 'None'].map(function (e) { return [{ Trailing: e }, exerciseRow(e)]; }),
      [['Name', 'TEXT', 'N-Back', 'Name'], ['Detail', 'TEXT', 'Memory', 'Detail'], ['Length', 'TEXT', '60 trials', 'Length'], ['Picture', 'INSTANCE_SWAP', first, 'Picture']], { cols: 3 });
    await defineOne(sec, 'Row/Key and value', 'Record rows on an exercise sheet.', row([txt('Your best', 'Body/Regular', 'ink', { name: 'Key', w: 'fill' }), txt('Not played yet', 'Body/Medium', 'muted', { name: 'Value' })]),
      [['Key', 'TEXT', 'Your best', 'Key'], ['Value', 'TEXT', 'Not played yet', 'Value']]);
    await defineOne(sec, 'Row/History', 'One finished measurement.', row([
      txt('Nov 28', 'Body/Regular', 'muted', { name: 'Date', w: 58 }), txt('IQ 112', 'Body/Medium', 'ink', { name: 'Score', w: 58 }), txt('High average', 'Body/Regular', 'muted', { name: 'Band', w: 'fill' }), icon('chevron-right', 12, 'faint', 'Chevron')], { pad: [12, 0, 12, 0], w: 334 }),
    [['Date', 'TEXT', 'Nov 28', 'Date'], ['Score', 'TEXT', 'IQ 112', 'Score'], ['Band', 'TEXT', 'High average', 'Band']]);
    function subtest(state) {
      return row([txt('Digit Span', 'Body/Row', 'ink', { name: 'Name', w: 'fill' }), state === 'Open' ? txt('~3 min', 'Body/Regular', 'muted', { name: 'Length' }) : icon('checkmark', 15, 'accent', 'Done'), icon('chevron-right', 12, 'faint', 'Chevron')], { h: 50, w: 362, gap: 8, pad: [0, 14, 0, 14] });
    }
    await defineSet(sec, 'Row/Subtest', 'A part of the measurement on the board.', [[{ State: 'Open' }, subtest('Open')], [{ State: 'Done' }, subtest('Done')]], [['Name', 'TEXT', 'Digit Span', 'Name'], ['Length', 'TEXT', '~3 min', 'Length']]);
    await defineOne(sec, 'Row/Included', 'What a measurement gives you, on the start page.', comp({ dir: 'H', w: 175, gap: 8 }, [
      box('Mark', { dir: 'V', pad: [4, 0, 0, 0] }, [icon('checkmark', 12, 'switch', 'Tick')]),
      box('Words', { dir: 'V', w: 'fill' }, [txt('IQ score', 'Body/Medium', 'ink', { name: 'Title', w: 'fill' }), txt('With its 95% range', 'Small/Regular', 'muted', { name: 'Detail', w: 'fill' })])]),
    [['Title', 'TEXT', 'IQ score', 'Title'], ['Detail', 'TEXT', 'With its 95% range', 'Detail']]);
    await defineOne(sec, 'Row/Step', 'One step of How to play.', row([
      box('Count', { dir: 'V', w: 22, h: 22, radius: 999, align: 'CENTER', justify: 'CENTER', fill: 'raised' }, [txt('1', 'Caption/Medium', 'muted', { name: 'Number' })]),
      txt('Tap the matching button when a cue repeats.', 'Body/Regular', 'ink', { name: 'Step', w: 'fill' })], { align: 'MIN', gap: 14, pad: [12, 0, 12, 0], w: 330 }),
    [['Number', 'TEXT', '1', 'Number'], ['Step', 'TEXT', 'Tap the matching button when a cue repeats.', 'Step']]);
    function setting(end, danger) {
      return row([txt('Studies', 'Body/Row', danger ? 'low' : 'ink', { name: 'Label', w: 'fill' }),
        end === 'Value' ? txt('Dark', 'Body/Row', 'muted', { name: 'Value' }) : null,
        end === 'Switch' ? inst('Switch', { On: 'Yes' }, null, { name: 'Switch' }) : end === 'Value' ? icon('chevron-up-down', 15, 'muted', 'Menu') : end === 'Chevron' ? icon('chevron-right', 13, 'faint', 'Chevron') : null], { h: 52, w: 370, gap: 6, pad: [0, 16, 0, 16] });
    }
    await defineSet(sec, 'Row/Setting', 'A system list row.', [[{ Kind: 'Chevron' }, setting('Chevron')], [{ Kind: 'Switch' }, setting('Switch')], [{ Kind: 'Value' }, setting('Value')], [{ Kind: 'Plain' }, setting('Plain')], [{ Kind: 'Danger' }, setting('Plain', true)]],
      [['Label', 'TEXT', 'Studies', 'Label'], ['Value', 'TEXT', 'Dark', 'Value']], { cols: 3 });
    function practice(p) {
      const track = box('Track', { w: 'fill', h: 6, radius: 999, fill: 'raised', clip: true }, [at(rect('Fill', 260 * p / 100, 6, 'accent', 999), 0, 0)]);
      return comp({ dir: 'H', w: 334, gap: 10, align: 'CENTER' }, [txt('Focus', 'Body/Regular', 'ink', { name: 'Area', w: 64 }), track]);
    }
    await defineSet(sec, 'Row/Practice', 'How much an area is trained, against the most trained one.', [15, 30, 50, 70, 85, 100].map(function (p) { return [{ Share: p + '%' }, practice(p)]; }), [['Area', 'TEXT', 'Focus', 'Area']], { cols: 3 });
  });
}

/// A year of training, 53 weeks by 7 days, one vector per level.
function yearArt(busy) {
  const cell = (334 - 2 * 52) / 53, paths = ['', '', '', '', ''];
  let seed = 7;
  for (let w = 0; w < 53; w++) {
    for (let d = 0; d < 7; d++) {
      if (w === 52 && d > 2) continue;
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const roll = seed / 2147483648, x = w * (cell + 2), y = d * (cell + 2);
      const level = busy && w > 49 && roll < 0.75 ? 1 + Math.floor(roll * 5.3) : 0;
      paths[level] += P('M', x, y, 'L', x + cell, y, 'L', x + cell, y + cell, 'L', x, y + cell, 'Z') + ' ';
    }
  }
  const kids = [];
  paths.forEach(function (data, i) {
    if (!data) return;
    const v = vector('Level ' + i, data.trim());
    v.fills = [paint(i ? ['accent', [0, 0.3, 0.5, 0.75, 1][i]] : 'raised')];
    v.cornerRadius = 1;
    kids.push(v);
  });
  return box('Year', { w: 334, h: 44 }, kids);
}

async function buildCards(canvas) {
  await section(canvas, 'Cards', 2000, async function (sec) {
    function stat(i, value, label, style) {
      return box('Figure ' + i, { dir: 'V', w: 'fill', gap: 3, align: 'CENTER' }, [txt(value, style, 'ink', { name: 'Value ' + i }), txt(label, 'Caption/Regular', 'muted', { name: 'Label ' + i })]);
    }
    function strip(list, style) {
      const kids = [];
      list.forEach(function (s, i) {
        if (i) kids.push(rect('Line', 1, 28, 'line'));
        kids.push(stat(i + 1, s[0], s[1], style));
      });
      return comp({ dir: 'H', w: style === 'Title/Section' ? 370 : 362, align: 'CENTER', pad: style === 'Title/Section' ? [14, 0, 14, 0] : 16, radius: 16, fill: 'card' }, kids);
    }
    const props = [];
    [['6', 'This week'], ['6', 'Day streak'], ['62', 'Minutes trained'], ['0:31', 'Time']].forEach(function (d, i) {
      props.push(['Value ' + (i + 1), 'TEXT', d[0], 'Value ' + (i + 1)], ['Label ' + (i + 1), 'TEXT', d[1], 'Label ' + (i + 1)]);
    });
    await defineSet(sec, 'Card/Statistics', 'Three figures on My brain; three or four on an exercise result.', [
      [{ Use: 'My brain', Figures: 3 }, strip([['6', 'This week'], ['6', 'Day streak'], ['62', 'Minutes trained']], 'Title/Section')],
      [{ Use: 'Result', Figures: 3 }, strip([['60%', 'Accuracy'], ['10', 'Trials'], ['0:45', 'Time']], 'Body/Nav title')],
      [{ Use: 'Result', Figures: 4 }, strip([['69%', 'Accuracy'], ['1153 ms', 'Avg speed'], ['13', 'Trials'], ['0:31', 'Time']], 'Body/Nav title')]], props, { cols: 3 });
    await defineOne(sec, 'Card/Metric', 'One figure of the training record.', comp({ dir: 'V', w: 162, gap: 4, pad: 12, radius: 12, fill: 'raised' }, [txt('Training time', 'Caption/Regular', 'muted', { name: 'Label', w: 'fill' }), txt('24 min', 'Title/Section', 'ink', { name: 'Value', w: 'fill' })]),
      [['Label', 'TEXT', 'Training time', 'Label'], ['Value', 'TEXT', '24 min', 'Value']]);
    function age(known) {
      const node = comp({ dir: 'V', w: 370, gap: 14, pad: [28, 16, 16, 16], align: 'CENTER' }, [
        box('Age', { dir: 'V', gap: 4, align: 'CENTER' }, [txt(known ? '28' : '27', 'Display/Brain age', 'ink', { name: 'Number', fx: known ? null : 'Blur/Unknown brain age' }), txt('Brain age', 'Heading/Brain age', 'ink', { name: 'Caption' })]),
        known ? txt('2 years younger than your age group (25 to 34). Measured Nov 28.', 'Small/Regular', 'muted', { name: 'Note', align: 'CENTER', w: 'fill' }) : null,
        inst('Button', { Kind: 'Quiet' }, { Label: known ? 'Measure again' : 'Find out yours' }, { name: 'Action', w: 'fill' })]);
      return glow(node, { radius: 16, start: 3.6, halo: 'Halo/Card', haloOpacity: 0.3, fill: 'card' });
    }
    await defineSet(sec, 'Card/Brain age', 'The travelling-light box, one turn in 6 s. The number is blurred and rolling until there is a measurement.', [[{ Measured: 'No' }, age(false)], [{ Measured: 'Yes' }, age(true)]], [['Number', 'TEXT', '28', 'Number'], ['Note', 'TEXT', '2 years younger than your age group (25 to 34). Measured Nov 28.', 'Note']], { cols: 2, gap: 48 });
    const example = comp({ dir: 'V', w: 370, h: 308, gap: 12, align: 'CENTER', justify: 'CENTER' }, [
      ring(true, 104, true, { scale: 98 / 188, name: 'IQ ring' }), abilities([101, 117, 97, 83, 119, 96], true, 55 / 84, 8, 10)]);
    await defineOne(sec, 'Card/Example result', 'ResultPreview. The real result with made-up numbers blurred out. It glides to the next example every 4.6 s.', glow(example, { radius: 16, start: 50, halo: 'Halo/Card', haloOpacity: 0.3, fill: 'card' }));
    function playlist(kind) {
      const fresh = kind === 'Create';
      return comp({ dir: 'H', w: 370, gap: 14, pad: 16, align: 'CENTER', radius: 16, fill: 'card' }, [
        fresh ? box('Plus', { dir: 'V', w: 44, h: 44, radius: 12, align: 'CENTER', justify: 'CENTER', fill: ['ink', 0.05] }, [icon('plus', 17, 'muted')]) : picture('Daily detox', 44),
        box('Words', { dir: 'V', w: 'fill', gap: 3 }, [txt(fresh ? 'Create new playlist' : 'Daily detox', 'Heading/Card', 'ink', { name: 'Name', w: 'fill' }),
          txt(fresh ? 'Your own exercises, back to back.' : "Eight short exercises. Finish it and today's training is done.", 'Body/Regular', 'muted', { name: 'Detail', w: 'fill' }),
          fresh ? null : txt('8 blocks, 14 min', 'Caption/Medium', 'muted', { name: 'Length', w: 'fill' })]),
        icon('chevron-right', 13, 'faint', 'Chevron')]);
    }
    await defineSet(sec, 'Card/Playlist', 'RoutineCard and the row that makes a new one.', [[{ Kind: 'Playlist' }, playlist('Playlist')], [{ Kind: 'Create' }, playlist('Create')]], [['Name', 'TEXT', 'Daily detox', 'Name'], ['Detail', 'TEXT', "Eight short exercises. Finish it and today's training is done.", 'Detail']], { cols: 2 });
    function activity(busy) {
      const legend = box('Legend', { dir: 'H', w: 'fill', gap: 5, align: 'CENTER' }, [txt(busy ? '14 active days' : '1 active day', 'Caption/Regular', 'muted', { name: 'Days', w: 'fill' }), txt('Less', 'Caption/Regular', 'muted')]
        .concat([0, 0.3, 0.5, 0.75, 1].map(function (l) { return rect('Level', 9, 9, l ? ['accent', l] : 'raised', 1.5); })).concat([txt('More', 'Caption/Regular', 'muted')]));
      return comp({ dir: 'V', w: 370, gap: 12, pad: 18, radius: 16, fill: 'card' }, [txt(busy ? '16 sessions in the last year' : '1 session in the last year', 'Heading/Card', 'ink', { name: 'Title', w: 'fill' }), yearArt(busy), legend]);
    }
    await defineOne(sec, 'Card/Activity', 'The last 53 weeks, brighter with more sessions in a day.', activity(true), [['Title', 'TEXT', '16 sessions in the last year', 'Title'], ['Days', 'TEXT', '14 active days', 'Days']]);
  });
}

function keyArt(on) {
  return comp({ dir: 'V', w: 107, h: 78, radius: 16, align: 'CENTER', justify: 'CENTER', fill: on ? 'raised' : 'screen', stroke: on ? 'faint' : 'line' }, [txt('1', 'Button/Key', 'ink', { name: 'Number' })]);
}
function discArt(kind) {
  const o = { dir: 'V', w: 28, h: 28, radius: 999, align: 'CENTER', justify: 'CENTER' };
  if (kind === 'Right') o.fill = 'high'; else if (kind === 'Wrong') o.fill = 'low'; else if (kind === 'Empty') o.fill = 'raised'; else { o.stroke = 'ink'; o.strokeW = 2.5; }
  const mark = kind === 'Right' ? icon('checkmark', 15) : kind === 'Wrong' ? icon('xmark', 15) : null;
  if (mark) recolorRaw(mark, 0);
  return comp(o, [mark]);
}

async function buildPlayParts(canvas) {
  await section(canvas, 'In play', 1900, async function (sec) {
    await defineSet(sec, 'Player/Progress', 'A rounded 4 pt track in its own strip under the top bar. It never touches the close button.', [5, 40, 60, 90].map(function (p) {
      return [{ Progress: p + '%' }, comp({ w: 362, h: 4, radius: 999, fill: 'raised', clip: true }, [at(rect('Fill', 362 * p / 100, 4, 'accent', 999), 0, 0)])];
    }), null, { cols: 2 });
    function bar(kind) {
      const close = box('Close', { dir: 'V', w: 58, h: 58, radius: 999, align: 'CENTER', justify: 'CENTER', fill: 'glass', stroke: 'glassLine' }, [icon('xmark', 16)]);
      const count = kind === 'Playlist' ? box('Block', { dir: 'H', h: 32, pad: [0, 12, 0, 12], radius: 999, align: 'CENTER', fill: 'raised' }, [txt('1 of 8', 'Caption/Medium', 'muted', { name: 'Count' })]) : null;
      return comp({ w: 402, h: 70 }, [
        at(txt('How to play', 'Body/Medium', 'muted', { name: 'Status', align: 'CENTER', w: 210 }), 96, 21),
        at(box('Controls', { dir: 'H', w: 362, h: 58, align: 'CENTER', justify: 'SPACE_BETWEEN' }, [close, count]), 20, 2),
        kind === 'Running' ? at(inst('Player/Progress', { Progress: '40%' }, null, { name: 'Progress' }), 20, 66) : null]);
    }
    await defineSet(sec, 'Player/Top bar', 'Close, what is happening, and the block of a playlist.', [[{ Kind: 'Plain' }, bar('Plain')], [{ Kind: 'Running' }, bar('Running')], [{ Kind: 'Playlist' }, bar('Playlist')]], [['Status', 'TEXT', 'How to play', 'Status'], ['Count', 'TEXT', '1 of 8', 'Count']], { cols: 3 });
    function square(on) { return comp({ w: 100, h: 100, radius: 8, fill: on ? 'ink' : 'card', stroke: on ? 'ink' : 'line' }, []); }
    await defineSet(sec, 'N-Back/Square', 'One square of the board. The centre one is empty like the rest.', [[{ State: 'Rest' }, square(false)], [{ State: 'Lit' }, square(true)]]);
    const rows = [0, 1, 2].map(function (r) { return box('Row ' + (r + 1), { dir: 'H', gap: 10 }, [0, 1, 2].map(function (c) { return inst('N-Back/Square', { State: 'Rest' }, null, { name: 'Square ' + (r * 3 + c + 1) }); })); });
    await defineOne(sec, 'N-Back/Board', 'NBackBoard.swift. 320 pt, gap 10. Set one square to Lit.', comp({ dir: 'V', gap: 10 }, rows));
    function match(state) {
      const fill = { Default: 'card', Pressed: 'raised', Right: 'hit', Wrong: 'miss' }[state], line = { Default: 'line', Pressed: 'ink', Right: 'hit', Wrong: 'miss' }[state];
      const label = txt('Position', 'Body/Nav title', 'ink', { name: 'Cue' });
      if (state === 'Right' || state === 'Wrong') label.fills = [solid(255)];
      return comp({ dir: 'V', w: 96, h: 96, radius: 999, align: 'CENTER', justify: 'CENTER', fill: fill, stroke: line }, [label]);
    }
    await defineSet(sec, 'N-Back/Match button', 'One per active cue. Turns green or red when right or wrong is shown.', ['Default', 'Pressed', 'Right', 'Wrong'].map(function (s) { return [{ State: s }, match(s)]; }), [['Cue', 'TEXT', 'Position', 'Cue']]);
    await defineSet(sec, 'CCT/Key', 'A number key.', [[{ State: 'Default' }, keyArt(false)], [{ State: 'Pressed' }, keyArt(true)]], [['Number', 'TEXT', '1', 'Number']]);
    await defineSet(sec, 'Player/Answer', 'One answer in the trail: AnswerTrail.swift.', ['Right', 'Wrong', 'Waiting', 'Empty'].map(function (s) { return [{ State: s }, discArt(s)]; }));
    await defineOne(sec, 'Player/Answer trail', 'The last answers of a run in CCT and RRT, the one awaited as an open ring.', comp({ dir: 'H', gap: 10 }, [1, 2, 3, 4, 5, 6, 7, 8].map(function (i) {
      return inst('Player/Answer', { State: i === 6 ? 'Wrong' : i === 8 ? 'Waiting' : 'Right' }, null, { name: 'Answer ' + i });
    })));
  });
}

async function buildChrome(canvas) {
  await section(canvas, 'System chrome', 2000, async function (sec) {
    await defineOne(sec, 'System/Status bar', 'iPhone 17 Pro, 62 pt.', comp({ w: 402, h: 62 }, [at(txt('9:41', 'Body/Time', 'ink', { name: 'Time', align: 'CENTER', w: 80 }), 34, 22),
      at(box('Signals', { dir: 'H', gap: 6, align: 'CENTER' }, [icon('cellular', 18), icon('wifi', 18), icon('battery', 27)]), 292, 20)]));
    await defineOne(sec, 'System/Home indicator', 'Bottom of every full screen.', comp({ w: 402, h: 24 }, [at(rect('Bar', 139, 5, 'ink', 999), 131.5, 11)]));
    function tabs(active) {
      return comp({ dir: 'H', w: 273, h: 62, pad: 4, radius: 999, fill: 'glass', stroke: 'glassLine' }, [['Shop', 'storefront'], ['My brain', 'brain'], ['Exercises', 'grid']].map(function (t) {
        return box(t[0], { dir: 'V', w: 'fill', h: 'fill', gap: 2, align: 'CENTER', justify: 'CENTER', radius: 999, fill: t[0] === active ? 'glassThumb' : null }, [icon(t[1], 26, 'ink', 'Icon'), txt(t[0], 'Caption/Tab', 'ink', { name: 'Label' })]);
      }));
    }
    await defineSet(sec, 'System/Tab bar', 'The system tab bar on Liquid Glass, 22 pt above the bottom edge.', ['Shop', 'My brain', 'Exercises'].map(function (t) { return [{ Active: t }, tabs(t)]; }), null, { cols: 3 });
    function sheet(kind) {
      function pill(t, layer) { return box(layer, { dir: 'H', h: 42, pad: [0, 16, 0, 16], radius: 999, align: 'CENTER', fill: 'glass', stroke: 'glassLine' }, [txt(t, 'Body/Row', 'ink', { name: layer + ' label' })]); }
      const left = box('Left', { dir: 'H', w: 110 }, [kind === 'Cancel' || kind === 'Both' ? pill('Cancel', 'Cancel') : null]);
      const right = box('Right', { dir: 'H', w: 110, justify: 'MAX' }, [kind === 'Done' || kind === 'Both' ? pill('Done', 'Done') : null]);
      return comp({ dir: 'V', w: 386, pad: [6, 14, 8, 14], gap: 8, align: 'CENTER' }, [rect('Grabber', 36, 5, 'faint', 999),
        box('Bar', { dir: 'H', w: 'fill', align: 'CENTER', justify: 'SPACE_BETWEEN' }, [left, txt('Exercise', 'Body/Nav title', 'ink', { name: 'Title' }), right])]);
    }
    await defineSet(sec, 'System/Sheet header', 'Grabber, title and the system buttons.', ['Cancel', 'Done', 'Both'].map(function (k) { return [{ Buttons: k }, sheet(k)]; }), [['Title', 'TEXT', 'Exercise', 'Title']], { cols: 3 });
    await defineOne(sec, 'System/Large title', 'Navigation title at regular weight.', comp({ dir: 'V', w: 402, h: 110, pad: [0, 16, 8, 16], justify: 'MAX' }, [txt('Explore exercises', 'Title/Page', 'ink', { name: 'Title', w: 'fill' })]), [['Title', 'TEXT', 'Explore exercises', 'Title']]);
  });
}

// ---------------------------------------------------------------- screens

const TAB_Y = 790;

/// An iPhone 17 Pro screen: 402 x 874, status bar on top, contents below.
function phone(name, kids, o) {
  o = o || {};
  // Placed layers (a floating bar) go over the page.
  const placed = function (k) { return !!(want.get(k.id) || {}).at; };
  const node = box(name, { dir: 'V', w: 402, h: 874, fill: 'screen', clip: true }, [inst('System/Status bar')]
    .concat(kids.filter(function (k) { return !placed(k); }), kids.filter(placed)));
  node.cornerRadius = 40;
  if (o.tab) add(node, at(inst('System/Tab bar', { Active: o.tab }, null, { name: 'Tab bar' }), 64.5, TAB_Y));
  add(node, at(inst('System/Home indicator'), 0, 850));
  return node;
}
/// The page under the status bar. It is clipped where the screen ends and scrolls in a prototype.
function page(kids, o) {
  return box('Content', Object.assign({ dir: 'V', w: 'fill', h: 'fill', pad: [0, 16, 0, 16], clip: true, scroll: true }, o || {}), kids);
}
function primary(label, o) { return inst('Button', { Kind: 'Primary' }, { Label: label }, Object.assign({ name: label, w: 'fill' }, o || {})); }
function quiet(label, o) { return inst('Button', { Kind: 'Quiet' }, { Label: label }, Object.assign({ name: label, w: 'fill' }, o || {})); }
function card(name, gap, pad, kids) { return box(name, { dir: 'V', w: 'fill', gap: gap, pad: pad, radius: 16, fill: 'card' }, kids); }

/// One screen in a section, on its own: a mistake costs this screen only.
async function screen(sec, name, about, build) {
  await attempt('Screen ' + name, async function () {
    const node = await build();
    await flush();
    node.name = name;
    show(sec, node, name.split(' / ').pop(), about);
    SCREENS[name] = node;
  });
}
/// The same screen in the Light mode of the Color collection.
async function lightCopy(sec, name) {
  if (!lightMode || !SCREENS[name]) return;
  await attempt('Light copy of ' + name, async function () {
    const copy = SCREENS[name].clone();
    copy.name = name + ', light';
    copy.setExplicitVariableModeForCollection(colorCollection, lightMode);
    show(sec, copy, name.split(' / ').pop() + ', light', 'The same layers with Color set to Light.');
    SCREENS[copy.name] = copy;
  });
}

/// Prototype links between screens on one page.
async function link(from, layer, to, how) {
  await attempt('Link ' + from + ' to ' + to, async function () {
    const a = SCREENS[from], b = SCREENS[to];
    if (!a || !b) return;
    const node = layer ? a.findOne(function (n) { return n.name === layer; }) : a;
    if (!node) throw new Error('no layer "' + layer + '"');
    await node.setReactionsAsync([{
      trigger: how === 'after' ? { type: 'AFTER_TIMEOUT', timeout: 0.8 } : { type: 'ON_CLICK' },
      actions: [{ type: 'NODE', destinationId: b.id, navigation: 'NAVIGATE', transition: { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.25 }, resetVideoPosition: false }]
    }]);
  });
}
async function flow(canvas, name, start) {
  await attempt('Flow ' + name, async function () {
    if (SCREENS[start]) canvas.page.flowStartingPoints = canvas.page.flowStartingPoints.concat([{ nodeId: SCREENS[start].id, name: name }]);
  });
}

// Shop

function shopScreen(o) {
  const cards = [['5', '100'], ['15', '300'], ['60', '1,200']].map(function (m) {
    const state = o.poor ? 'Unaffordable' : o.picked === m[0] ? 'Picked' : 'Default';
    const i = inst('Shop/Unlock card', { State: state, Minutes: m[0] }, null, { name: m[0] + ' minutes', w: 'fill' });
    if (o.unlocked) i.findOne(function (n) { return n.name === 'Minutes'; }).characters = '+' + m[0] + ' min';
    return i;
  });
  const buy = inst('Button', { Kind: 'Primary', State: o.picked ? 'Default' : 'Disabled' }, { Label: 'Buy screen time', 'Show token': true }, { name: 'Buy screen time', w: 'fill' });
  const corners = inst('Shop/Corner figures', { 'Trained today': o.percent ? 'Yes' : 'No' }, { Days: o.streak }, { name: 'Corner figures' });
  nested(corners, 'Tokens', 'Token/Amount', null, { Amount: o.tokens });
  return phone('Shop', [
    page([
      box('Today', { dir: 'V', w: 'fill', gap: 16, align: 'CENTER' }, [
        inst('Shop/Training arc', { Progress: o.percent + '%' }, null, { name: 'Training arc' }), quiet('Train', { w: undefined })]),
      box('Prices', { dir: 'V', w: 'fill', gap: 14 }, [
        box('Unlocks', { dir: 'V', w: 'fill', gap: 10 }, [box('Cards', { dir: 'H', w: 'fill', h: 152, gap: 10, align: 'CENTER' }, cards), buy]),
        inst('Shop/Locked apps card', { State: o.apps }, null, { name: 'Locked apps', w: 'fill' })]),
      at(corners, 16, 8)
    ], { pad: [32, 16, 0, 16], gap: 32 })
  ], { tab: 'Shop' });
}

async function buildShop(canvas) {
  await goTo(canvas, 'Shop', 'The first tab: tokens earned by training buy screen time. One white button, nothing picked at first.');
  await section(canvas, 'Shop', 2000, async function (sec) {
    await screen(sec, 'Shop / Nothing picked', 'Buy is dim until a card is picked.', function () { return shopScreen({ tokens: '1,700', streak: '6', percent: 17, apps: 'Locked' }); });
    await screen(sec, 'Shop / 60 min picked', 'The picked card stands taller with a white strip.', function () { return shopScreen({ tokens: '1,700', streak: '6', percent: 17, apps: 'Locked', picked: '60' }); });
    await screen(sec, 'Shop / Daily goal reached', 'A full arc pays 400 once a day.', function () { return shopScreen({ tokens: '2,900', streak: '6', percent: 100, apps: 'Locked' }); });
    await screen(sec, 'Shop / Unlocked', 'After buying: apps in full colour, time running, cards add time.', function () { return shopScreen({ tokens: '1,400', streak: '6', percent: 17, apps: 'Unlocked', unlocked: true }); });
    await screen(sec, 'Shop / First day', 'No tokens, no streak, no apps chosen.', function () { return shopScreen({ tokens: '0', streak: '0', percent: 0, apps: 'Empty', poor: true }); });
    await lightCopy(sec, 'Shop / 60 min picked');
  });
  await link('Shop / Nothing picked', '60 minutes', 'Shop / 60 min picked');
  await link('Shop / 60 min picked', '60 minutes', 'Shop / Nothing picked');
  await link('Shop / 60 min picked', 'Buy screen time', 'Shop / Unlocked');
  await flow(canvas, 'Buy screen time', 'Shop / Nothing picked');
}

// My brain

function brainNav(on) {
  return at(box('Navigation bar', { dir: 'H', w: 402, h: 54, align: 'MIN', justify: 'CENTER' }, [
    inst('Segmented control', { Style: 'Glass', Segments: 2, Selected: on }, { First: 'Overview', Second: 'Measure' }, { name: 'Page switch' }),
    on === 1 ? at(box('Settings', { dir: 'V', w: 47, h: 47, radius: 999, align: 'CENTER', justify: 'CENTER', fill: 'glass', stroke: 'glassLine' }, [icon('person-circle', 24)]), 339, 0) : null
  ]), 0, 62);
}
function rowsWithLines(rows, inset) {
  const out = [];
  rows.forEach(function (r, i) { if (i) out.push(divider(inset)); out.push(r); });
  return out;
}
function exRow(name, trailing, more) {
  const e = exercise(name);
  const props = Object.assign({ Name: e[3], Detail: e[2].split(', ')[0], Picture: C['Exercise/Picture'].variants['Exercise=' + name].id }, more || {});
  return inst('Row/Exercise', { Trailing: trailing }, props, { name: name, w: 'fill' });
}
function overviewCards(measured, busy) {
  const stats = inst('Card/Statistics', { Use: 'My brain', Figures: 3 }, measured ? { 'Value 1': '112', 'Label 1': 'IQ' } : busy ? null : { 'Value 1': '0', 'Value 2': '0', 'Value 3': '0' }, { name: 'Figures', w: 'fill' });
  const out = [inst('Card/Brain age', { Measured: measured ? 'Yes' : 'No' }, null, { name: 'Brain age' }), stats];
  if (!busy) {
    out.push(card('First exercise', 14, 18, [
      stack('Words', 6, [txt('Start your first exercise', 'Heading/Card', 'ink', { w: 'fill' }), txt('A few minutes a day. Your streak, activity and progress fill in from here.', 'Body/Regular', 'muted', { w: 'fill' })]),
      stack('Exercises', 0, rowsWithLines(['N-Back', 'Relational Reasoning', 'Mental Math'].map(function (n) { return exRow(n, 'Play'); }), 42))]));
    return out;
  }
  out.push(inst('Card/Activity', null, null, { name: 'Activity' }));
  function metric(l, v) { return inst('Card/Metric', null, { Label: l, Value: v }, { name: l, w: 'fill' }); }
  out.push(card('Training record', 12, 18, [
    txt('Training record', 'Title/Section', 'ink'),
    inst('Segmented control', { Style: 'Plain', Segments: 4, Selected: 2 }, { First: 'Day', Second: 'Week', Third: 'Month', Fourth: 'All time' }, { name: 'Range', w: 'fill' }),
    box('Row 1', { dir: 'H', w: 'fill', gap: 10 }, [metric('Training time', '24 min'), metric('Sessions', '6')]),
    box('Row 2', { dir: 'H', w: 'fill', gap: 10 }, [metric('Accuracy', '81%'), metric('Tokens earned', '1,020')])]));
  const played = [['N-Back', 'Best 4-back, 6 sessions'], ['Relational Reasoning', 'Best 4, 2 sessions'], ['Cognitive Control Training', 'Best Level 4, 1 session'], ['Mental Math', 'Best 8 / 10, 2 sessions'], ['Grid Memory', 'Best 8, 3 sessions']];
  out.push(card('Progress by exercise', 4, 18, [txt('Progress by exercise', 'Heading/Card', 'ink')].concat(rowsWithLines(played.map(function (p) { return exRow(p[0], p[1].indexOf(' 1 session') > 0 ? 'None' : 'Trend', { Detail: p[1] }); }), 42))));
  out.push(card('Practice', 12, 18, [txt('Where your practice goes', 'Heading/Card', 'ink'),
    stack('Areas', 8, [['Focus', 85], ['Memory', 100], ['Speed', 15], ['Logic', 30], ['Verbal', 15], ['Math', 30]].map(function (a) { return inst('Row/Practice', { Share: a[1] + '%' }, { Area: a[0] }, { name: a[0] }); })),
    txt('How much you train each area and how accurately, not a measure of ability. Your measured profile is under Measure.', 'Caption/Regular', 'faint', { w: 'fill' })]));
  return out;
}
function overview(measured, busy) {
  return phone('Overview', [brainNav(1), page(overviewCards(measured, busy), { pad: [58, 16, 20, 16], gap: 14 })], { tab: 'My brain' });
}
function results(scale, gaps) {
  return box('Result', { dir: 'V', w: 'fill', gap: gaps[0], align: 'CENTER' }, [
    box('IQ', { dir: 'V', gap: gaps[1], align: 'CENTER' }, [ring(true, 112, false, { scale: scale }),
      box('Standing', { dir: 'V', gap: 3, align: 'CENTER' }, [txt('Top 21%', 'Title/Standing', 'ink'), txt('Brain age 28', 'Button/Strip', 'muted')])]),
    abilities([118, 115, 109, 104, 97, 101], false, scale, gaps[2], gaps[3])]);
}

async function buildBrain(canvas) {
  await goTo(canvas, 'My brain', 'Brain age and training on Overview, the cognitive measurement on Measure. Settings sit behind the person button.');
  await section(canvas, 'Overview', 2400, async function (sec) {
    await screen(sec, 'My brain / Overview, first day', 'Nothing trained or measured yet.', function () { return overview(false, false); });
    await screen(sec, 'My brain / Overview, training', 'Trained, not measured: the brain age is still blurred.', function () { return overview(false, true); });
    await screen(sec, 'My brain / Overview, measured', 'IQ joins the figures.', function () { return overview(true, true); });
    await screen(sec, 'My brain / Overview, whole page', 'Everything on the page, without the scroll.', function () {
      return box('Whole page', { dir: 'V', w: 402, fill: 'screen', clip: true }, [inst('System/Status bar'), box('Content', { dir: 'V', w: 'fill', pad: [58, 16, 24, 16], gap: 14 }, overviewCards(true, true)), brainNav(1)]);
    });
    await lightCopy(sec, 'My brain / Overview, measured');
  });
  await section(canvas, 'Measure', 2400, async function (sec) {
    await screen(sec, 'My brain / Measure, start', 'One page, no scroll. The example is blurred.', function () {
      const items = [['IQ score', 'With its 95% range'], ['Percentile', 'How rare your score is'], ['Brain age', 'Against your age group'], ['Six abilities', 'Each scored on its own'], ['Profile', 'Strongest and weakest'], ['Monthly retest', 'Track what changes']];
      function pair(i) { return box('Row', { dir: 'H', w: 'fill', gap: 12 }, [0, 1].map(function (k) { return inst('Row/Included', null, { Title: items[i + k][0], Detail: items[i + k][1] }, { name: items[i + k][0], w: 'fill' }); })); }
      return phone('Measure', [brainNav(2), page([
        stack('Intro', 6, [txt('Cognitive measurement', 'Title/Measure', 'ink', { w: 'fill' }), txt('Your IQ, brain age and six abilities in about 16 minutes.', 'Body/Regular', 'muted', { w: 'fill' })], { pad: [0, 4, 0, 4] }),
        inst('Card/Example result', null, null, { name: 'Example result' }),
        stack('Included', 12, [pair(0), pair(2), pair(4)], { pad: [0, 4, 0, 4] }),
        stack('Start', 10, [inst('Button', { Kind: 'Glow' }, { Label: 'Start the measurement' }, { name: 'Start the measurement', w: 'fill' }), txt('Not a clinical or diagnostic assessment.', 'Caption/Regular', 'muted', { align: 'CENTER', w: 'fill' })])
      ], { pad: [58, 16, 0, 16], gap: 16 })], { tab: 'My brain' });
    });
    await screen(sec, 'My brain / Measure, under way', 'Six subtests in any order, each in one sitting.', function () {
      function group(title, meta, rows) {
        return stack(title, 6, [box('Heading', { dir: 'H', gap: 8, align: 'CENTER', pad: [0, 4, 0, 4] }, [txt(title, 'Body/Medium', 'ink'), meta ? txt(meta, 'Caption/Regular', 'muted') : null]), card('Rows', 0, 4, rows)]);
      }
      function sub(n, done, len) { return inst('Row/Subtest', { State: done ? 'Done' : 'Open' }, { Name: n, Length: len || '' }, { name: n, w: 'fill' }); }
      return phone('Measure', [brainNav(2), page([
        stack('Intro', 8, [txt('Cognitive measurement', 'Small/Medium', 'muted'), txt('2 of 6 subtests done.', 'Title/Hero', 'ink', { w: 'fill' }), txt("The lifestyle questions or any subtest, in any order. Each subtest is one sitting: you can stop early, but you can't come back to it.", 'Body/Regular', 'muted', { w: 'fill' })], { pad: [0, 4, 4, 4] }),
        box('Total progress', { dir: 'H', w: 'fill', gap: 14, pad: 18, align: 'CENTER', radius: 16, fill: 'card' }, [inst('Score/Progress ring', { Done: '2 of 6' }, null, { name: 'Ring' }), stack('Words', 2, [txt('Total progress', 'Caption/Regular', 'muted'), txt('2 / 6 subtests', 'Heading/Card', 'ink')])]),
        group('Lifestyle', 'Sleep, food, exercise', [sub('Lifestyle questions', true)]),
        group('Verbal', '', [sub('Verbal', true)]), group('Logic', '', [sub('Fluid Reasoning', true)]), group('Spatial', '', [sub('Mental Rotation', false, '~2 min')]), group('Numbers', '', [sub('Quantitative', false, '~2 min')]), group('Memory', '', [sub('Digit Span', false, '~3 min')])
      ], { pad: [58, 16, 0, 16], gap: 14 })], { tab: 'My brain' });
    });
    await screen(sec, 'My brain / Result', 'The first thing after a test. The IQ counts up, the six rings follow 0.09 s apart.', function () {
      return phone('Result', [
        page([results(1, [34, 18, 18, 22])], { pad: [0, 20, 0, 20], justify: 'CENTER', scroll: false }),
        box('Actions', { dir: 'H', w: 'fill', gap: 10, pad: [0, 20, 48, 20] }, [quiet('Full report'), primary('Done')])]);
    });
    await screen(sec, 'My brain / Measure, measured', 'The latest result at 0.8 size, and a new measurement.', function () {
      return phone('Measure', [brainNav(2), page([
        card('Latest result', 16, 18, [
          stack('Intro', 8, [txt('Cognitive measurement', 'Title/Measure', 'ink', { w: 'fill' }), txt('Measured November 28. High average. Your December measurement is due.', 'Body/Regular', 'muted', { w: 'fill' })]),
          results(0.8, [28, 14, 14, 18]),
          stack('Start', 10, [inst('Button', { Kind: 'Glow' }, { Label: 'Start a new measurement' }, { name: 'Start a new measurement', w: 'fill' }), txt('About 16 minutes. Not a clinical or diagnostic assessment.', 'Caption/Regular', 'muted', { w: 'fill' })])]),
        card('History', 6, 18, [txt('History', 'Heading/Card', 'ink'), inst('Row/History', null, null, { name: 'Nov 28', w: 'fill' })])
      ], { pad: [58, 16, 0, 16], gap: 14 })], { tab: 'My brain' });
    });
    await lightCopy(sec, 'My brain / Result');
  });
  await link('My brain / Overview, first day', 'Page switch', 'My brain / Measure, start');
  await link('My brain / Overview, training', 'Page switch', 'My brain / Measure, start');
  await link('My brain / Measure, start', 'Page switch', 'My brain / Overview, training');
  await link('My brain / Measure, start', 'Start the measurement', 'My brain / Measure, under way');
  await link('My brain / Result', 'Done', 'My brain / Measure, measured');
  await link('My brain / Measure, measured', 'Page switch', 'My brain / Overview, measured');
  await flow(canvas, 'Measure', 'My brain / Overview, training');
}

// Exercises

function tile(name) {
  const e = exercise(name);
  return inst('Exercise/Tile', { Difficulty: e[1] }, { Name: name, Picture: C['Exercise/Picture'].variants['Exercise=' + name].id }, { name: name, w: 'fill' });
}
function library(category) {
  const list = EXERCISES.filter(function (e) { return category === 'All' || e[2].indexOf(category) >= 0; }).map(function (e) { return e[0]; });
  const rows = [];
  for (let i = 0; i < list.length; i += 2) {
    rows.push(box('Row ' + (i / 2 + 1), { dir: 'H', w: 'fill', gap: 10 }, [tile(list[i]), list[i + 1] ? tile(list[i + 1]) : box('Empty', { dir: 'H', w: 'fill', h: 1 }, [])]));
  }
  const chips = box('Categories', { dir: 'H', w: 'fill', h: 32, gap: 6, clip: true }, ['All', 'Memory', 'Focus', 'Reasoning', 'Spatial', 'Verbal', 'Math', 'Speed'].map(function (c) {
    return inst('Chip/Category', { State: c === category ? 'Selected' : 'Default' }, { Label: c }, { name: c });
  }));
  // The chips fade out before the edge and an arrow stands on the clear ground.
  const fade = rect('Fade', 92, 32, null);
  setPaints(fade, 'fills', [gradient('GRADIENT_LINEAR', ACROSS, [[0, 'screen', 0], [0.55, 'screen'], [1, 'screen']])]);
  add(chips, at(fade, 294, 0));
  add(chips, at(icon('chevron-right', 16), 358, 8));
  return page([
    stack('Switch', 0, [inst('Segmented control', { Style: 'Plain', Segments: 2, Selected: 1 }, { First: 'Exercises', Second: 'Playlists' }, { name: 'Section switch' })], { pad: [0, 16, 0, 0] }),
    chips, stack('Tiles', 10, rows, { pad: [0, 16, 0, 0] })
  ], { pad: [0, 0, 0, 16], gap: 16 });
}
function playlists() {
  return page([
    inst('Segmented control', { Style: 'Plain', Segments: 2, Selected: 2 }, { First: 'Exercises', Second: 'Playlists' }, { name: 'Section switch' }),
    stack('Presets', 12, [txt('Presets', 'Heading/Card', 'ink'), inst('Card/Playlist', { Kind: 'Playlist' }, null, { name: 'Daily detox' })]),
    stack('Yours', 12, [txt('Yours', 'Heading/Card', 'ink'), inst('Card/Playlist', { Kind: 'Create' }, { Name: 'Create new playlist', Detail: 'Your own exercises, back to back.' }, { name: 'Create new playlist' })])
  ], { gap: 18 });
}
/// A sheet over a page: the page dimmed, the sheet from 266 pt down.
function sheetOver(under, header, buttons, kids, action) {
  const node = phone('Sheet', under, { tab: 'Exercises' });
  add(node, at(rect('Scrim', 402, 874, 'scrim'), 0, 0));
  add(node, at(box('Sheet', { dir: 'V', w: 386, h: 600, radius: 38, clip: true, fill: 'screen', stroke: 'line' }, [
    inst('System/Sheet header', { Buttons: buttons }, { Title: header }, { name: 'Header' }),
    box('Content', { dir: 'V', w: 'fill', h: 'fill', gap: 16, pad: [6, 20, 0, 20], clip: true, scroll: true }, kids),
    box('Action', { dir: 'V', w: 'fill', pad: [8, 20, 20, 20] }, [primary(action)])]), 8, 266));
  return node;
}
function banner(pic, title, sub) {
  return box('Banner', { dir: 'V', w: 'fill', gap: 12, align: 'CENTER', pad: [14, 0, 6, 0] }, [picture(pic, 60), box('Words', { dir: 'V', w: 'fill', gap: 3, align: 'CENTER' }, [txt(title, 'Title/Section', 'ink'), txt(sub, 'Body/Regular', 'muted')])]);
}
function title() { return inst('System/Large title', null, { Title: 'Explore exercises' }, { name: 'Title' }); }

async function buildExercises(canvas) {
  await goTo(canvas, 'Exercises', 'Eleven exercises as tiles, and playlists one switch away.');
  await section(canvas, 'Library', 2000, async function (sec) {
    await screen(sec, 'Exercises / All', 'Two to a row, the hardest first.', function () { return phone('Exercises', [title(), library('All')], { tab: 'Exercises' }); });
    await screen(sec, 'Exercises / Memory', 'One category picked.', function () { return phone('Exercises', [title(), library('Memory')], { tab: 'Exercises' }); });
    await screen(sec, 'Exercises / Playlists', 'One preset, and your own.', function () { return phone('Playlists', [title(), playlists()], { tab: 'Exercises' }); });
    await lightCopy(sec, 'Exercises / All');
  });
  await section(canvas, 'Sheets', 2000, async function (sec) {
    await screen(sec, 'Exercises / Exercise sheet', 'What it trains, your record, Start.', function () {
      return sheetOver([title(), library('All')], 'Exercise', 'Cancel', [
        banner('N-Back', 'N-Back', 'Memory, Focus'),
        txt('Train position, color, shape, and audio matching with adaptive N-back sessions.', 'Body/Regular', 'ink', { w: 'fill' }),
        box('Level', { dir: 'H', w: 'fill', gap: 8 }, [txt('Hard', 'Caption/Bold', 'low'), txt('Most effective. The best transfer to fluid reasoning. Do these first.', 'Caption/Regular', 'muted', { w: 'fill' })]),
        card('Record', 0, 14, rowsWithLines([['Your best', 'Not played yet'], ['Sessions this week', '0'], ['Last played', 'Never']].map(function (r) { return inst('Row/Key and value', null, { Key: r[0], Value: r[1] }, { name: r[0], w: 'fill' }); })))
      ], 'Start');
    });
    await screen(sec, 'Exercises / Playlist sheet', 'The Daily detox: 800 tokens of trials, one full day.', function () {
      const blocks = [['N-Back', '60 trials'], ['Relational Reasoning', '10 trials'], ['Cognitive Control Training', '50 trials'], ['Inhibitory Control', '50 trials'], ['Grid Memory', '10 trials'], ['Sequence Memory', '10 trials'], ['Number Recall', '8 trials'], ['Word Memory', '25 trials']];
      return sheetOver([title(), playlists()], 'Playlist', 'Cancel', [
        banner('Daily detox', 'Daily detox', '8 blocks, about 14 minutes'),
        txt("Eight short exercises. Finish it and today's training is done.", 'Body/Regular', 'muted', { w: 'fill' }),
        card('Blocks', 0, 14, rowsWithLines(blocks.map(function (b) { return exRow(b[0], 'Length', { Length: b[1] }); }), 42))
      ], 'Start');
    });
  });
  await link('Exercises / All', 'N-Back', 'Exercises / Exercise sheet');
  await link('Exercises / Exercise sheet', 'Cancel', 'Exercises / All');
  await link('Exercises / All', 'Section switch', 'Exercises / Playlists');
  await link('Exercises / Playlists', 'Section switch', 'Exercises / All');
  await link('Exercises / Playlists', 'Daily detox', 'Exercises / Playlist sheet');
  await link('Exercises / Playlist sheet', 'Cancel', 'Exercises / Playlists');
  await flow(canvas, 'Find an exercise', 'Exercises / All');
}

// In play and results

function topBar(kind, status, count) {
  return inst('Player/Top bar', { Kind: kind }, Object.assign({ Status: status }, count ? { Count: count } : {}), { name: 'Top bar' });
}
function nbackScreen(lit, state, status) {
  const b = inst('N-Back/Board', null, null, { name: 'Board' });
  if (lit) nested(b, 'Square ' + lit, 'N-Back/Square', { State: 'Lit' });
  return phone('N-Back', [topBar('Running', status),
    page([b, box('Match', { dir: 'H', gap: 12 }, [inst('N-Back/Match button', { State: state }, { Cue: 'Position' }, { name: 'Position' }), inst('N-Back/Match button', { State: 'Default' }, { Cue: 'Sound' }, { name: 'Sound' })])],
      { pad: [76, 20, 0, 20], gap: 52, align: 'CENTER', scroll: false })]);
}
function resultScreen(o) {
  const stats = inst('Card/Statistics', { Use: 'Result', Figures: o.stats.length }, o.stats.reduce(function (p, s, i) { p['Value ' + (i + 1)] = s[0]; p['Label ' + (i + 1)] = s[1]; return p; }, {}), { name: 'Statistics', w: 'fill' });
  return phone('Result', [topBar(o.count ? 'Playlist' : 'Plain', '', o.count),
    page([
      box('Score', { dir: 'V', w: 'fill', gap: 14, align: 'CENTER' }, [
        txt(o.name, 'Small/Medium', 'muted', { name: 'Exercise' }), o.headline ? txt(o.headline, 'Title/Section', 'ink', { name: 'Headline' }) : null,
        box('Number', { dir: 'V', gap: 0, align: 'CENTER' }, [txt(o.label, 'Heading/Result label', 'muted', { name: 'What it is' }), txt(o.value, 'Display/Result', 'ink', { name: 'Value' })]),
        o.best ? inst('Badge/Small', { Style: 'Quiet' }, { Label: o.best }, { name: 'Badge' }) : inst('Badge/Result', { Kind: o.badge }, null, { name: 'Badge' })]),
      stats,
      o.sub ? txt(o.sub, 'Small/Regular', 'muted', { name: 'Note', align: 'CENTER', w: 'fill' }) : null,
      inst('Token/Amount', { Size: 'Result' }, { Amount: '+' + o.earned }, { name: 'Earned' }),
      o.goal ? box('Goal', { dir: 'H', gap: 6, align: 'CENTER' }, [txt('Daily goal reached', 'Body/Medium', 'ink'), inst('Token/Amount', { Size: 'Card' }, { Amount: '+400' }, { name: 'Bonus' })]) : null
    ], { pad: [20, 20, 0, 20], gap: 16, align: 'CENTER' }),
    box('Actions', { dir: 'V', w: 'fill', gap: 10, pad: [0, 20, 62, 20] }, o.next ? [primary(o.next)] : [primary('Play again'), box('More', { dir: 'H', w: 'fill', gap: 10 }, [quiet('How to play'), quiet('Done')])])
  ]);
}

async function buildPlay(canvas) {
  await goTo(canvas, 'In play and results', 'The full-screen player: how to play, 3-2-1, the game, the result.');
  await section(canvas, 'Playing', 2600, async function (sec) {
    await screen(sec, 'Play / How to play', 'Shown the first time.', function () {
      const steps = ['A stream of cues plays one at a time: a square lights up, a color, a shape, a sound.', 'Is the current cue the same as the one N steps back? At 2-back, compare to two cues ago.', "Tap the matching buttons when a cue repeats from N back. Say nothing if it doesn't.", "It's meant to feel hard. That mental strain is the training."];
      return phone('How to play', [topBar('Plain', 'How to play'), page([
        box('Heading', { dir: 'V', w: 'fill', gap: 10, align: 'CENTER' }, [picture('N-Back', 60), txt('Working memory', 'Small/Medium', 'muted'), txt('N-Back', 'Title/Hero', 'ink')]),
        card('Steps', 0, 16, rowsWithLines(steps.map(function (s, i) { return inst('Row/Step', null, { Number: String(i + 1), Step: s }, { name: 'Step ' + (i + 1), w: 'fill' }); }), 36))
      ], { pad: [12, 20, 0, 20], gap: 24 }), box('Actions', { dir: 'V', w: 'fill', pad: [0, 20, 62, 20] }, [primary('Start')])]);
    });
    await screen(sec, 'Play / Countdown', '3, 2, 1, each 0.75 s.', function () {
      return phone('Countdown', [topBar('Plain', 'Get ready'), page([txt('3', 'Display/Countdown', 'ink', { name: 'Count' }), txt('N-Back', 'Small/Regular', 'muted', { name: 'Exercise' })], { gap: 18, align: 'CENTER', justify: 'CENTER', pad: [0, 20, 62, 20], scroll: false })]);
    });
    await screen(sec, 'Play / N-Back', 'The cue lights one square.', function () { return nbackScreen(1, 'Default', '2-back, 10 / 24'); });
    await screen(sec, 'Play / N-Back, right', 'A match pressed at the right time.', function () { return nbackScreen(0, 'Right', '2-back, 10 / 24'); });
    await screen(sec, 'Play / CCT', 'Add each digit to the one before it. The trail shows the last answers.', function () {
      const rows = [0, 1, 2, 3, 4, 5].map(function (r) { return box('Row ' + (r + 1), { dir: 'H', w: 'fill', gap: 12 }, [1, 2, 3].map(function (c) { return inst('CCT/Key', { State: 'Default' }, { Number: String(r * 3 + c) }, { name: 'Key ' + (r * 3 + c), w: 'fill' }); })); });
      return phone('CCT', [topBar('Running', '7 answered, 0:11'), page([
        txt('Add previous + current', 'Button/Regular', 'muted', { name: 'Task' }), box('Voice', { dir: 'V', h: 50, justify: 'CENTER' }, [icon('waveform', 32, 'faint')]),
        stack('Keys', 12, rows), inst('Player/Answer trail', null, null, { name: 'Answer trail' })], { pad: [16, 28, 0, 28], gap: 12, align: 'CENTER', scroll: false })]);
    });
  });
  await section(canvas, 'Results', 2600, async function (sec) {
    await screen(sec, 'Result / First result', 'The label, the number, then the badge.', function () {
      return resultScreen({ name: 'Cognitive Control Training (CCT)', headline: 'Session complete', label: 'Score', value: '34', badge: 'First result', stats: [['69%', 'Accuracy'], ['1153 ms', 'Avg speed'], ['13', 'Trials'], ['0:31', 'Time']], sub: 'Pace went from 2.5 s to 2.3 s per digit.', earned: 26 });
    });
    await screen(sec, 'Result / New best in a playlist', 'Gold only for a personal best.', function () {
      return resultScreen({ count: '2 of 8', name: 'Relational Reasoning (RRT)', headline: '8 of 10 correct', label: 'Score', value: '486', badge: 'New best', stats: [['5 premises', 'Level'], ['80%', 'Accuracy'], ['1698 ms', 'Avg speed'], ['10', 'Trials']], sub: 'Next run starts at 5 premises.', earned: 150, next: 'Continue playlist' });
    });
    await screen(sec, 'Result / Daily goal reached', 'The last block of the Daily detox.', function () {
      return resultScreen({ count: '8 of 8', name: 'Word Memory', headline: 'Great memory!', label: 'Words correct', value: '21', badge: 'First result', stats: [['84%', 'Accuracy'], ['25', 'Trials'], ['0:31', 'Time']], earned: 50, goal: true, next: 'Finish playlist' });
    });
    await screen(sec, 'Result / Below your best', 'A small badge names the score to beat.', function () {
      return resultScreen({ name: 'Grid Memory', headline: 'Sharp memory!', label: 'Reached', value: 'Level 6', best: 'Best Level 8', stats: [['60%', 'Accuracy'], ['10', 'Trials'], ['0:45', 'Time']], earned: 70 });
    });
    await lightCopy(sec, 'Result / First result');
  });
  await link('Play / How to play', 'Start', 'Play / Countdown');
  await link('Play / Countdown', null, 'Play / N-Back', 'after');
  await link('Play / N-Back', 'Position', 'Play / N-Back, right');
  await link('Result / First result', 'How to play', 'Play / How to play');
  await link('Result / First result', 'Play again', 'Play / Countdown');
  await flow(canvas, 'Play an exercise', 'Play / How to play');
}

// Settings

function group(titleText, rows, foot) {
  return stack(titleText || 'Group', 8, [titleText ? txt(titleText, 'Body/Medium', 'muted') : null,
    box('Rows', { dir: 'V', w: 'fill', radius: 26, fill: 'card', clip: true }, rowsWithLines(rows, 16)), foot ? txt(foot, 'Small/Regular', 'muted', { w: 'fill' }) : null]);
}
function setting(label, kind, value) { return inst('Row/Setting', { Kind: kind }, Object.assign({ Label: label }, value ? { Value: value } : {}), { name: label, w: 'fill' }); }
function settingsBody() {
  return box('Content', { dir: 'V', w: 'fill', h: 'fill', gap: 24, pad: [12, 16, 0, 16], clip: true, scroll: true }, [
    box('Profile', { dir: 'H', w: 'fill', gap: 14, pad: [14, 16, 14, 16], align: 'CENTER', radius: 26, fill: 'card' }, [
      box('Avatar', { dir: 'V', w: 56, h: 56, radius: 999, align: 'CENTER', justify: 'CENTER', fill: 'accent' }, [txt('G', 'Title/Section', 'onAccent')]),
      stack('Words', 4, [txt('Guest', 'Title/Section', 'ink'), txt('@guest', 'Caption/Regular', 'muted')]), txt('Edit', 'Body/Regular', 'muted'), icon('chevron-right', 13, 'faint')]),
    group('Preferences', [setting('Daily reminder', 'Switch'), setting('Appearance', 'Value', 'Dark')]),
    group('About', [setting('Studies', 'Chevron'), setting('Discord', 'Plain'), setting('Privacy policy', 'Plain'), setting('Terms', 'Plain')]),
    group('Danger zone', [setting('Reset local progress', 'Danger')], 'Removes your scores, the measurement in progress and your answers from this iPhone.')]);
}
function fullSheet(name, header, buttons, body) {
  const node = phone(name, []);
  add(node, at(box('Sheet', { dir: 'V', w: 402, h: 812, radius: 38, clip: true, fill: 'screen', stroke: 'line', align: 'CENTER' }, [inst('System/Sheet header', { Buttons: buttons }, { Title: header }, { name: 'Header' }), body]), 0, 62), 1);
  return node;
}

async function buildSettings(canvas) {
  await goTo(canvas, 'Settings', 'A plain system list, opened from the person button on My brain.');
  await section(canvas, 'Settings', 2400, async function (sec) {
    await screen(sec, 'Settings / List', 'Profile, preferences, about, danger zone.', function () { return fullSheet('Settings', 'Settings', 'Done', settingsBody()); });
    await screen(sec, 'Settings / Edit profile', 'Name and username.', function () {
      return fullSheet('Edit profile', 'Edit profile', 'Done', box('Content', { dir: 'V', w: 'fill', h: 'fill', gap: 24, pad: [12, 16, 0, 16] }, [group('', [setting('Guest', 'Plain'), setting('guest', 'Plain')], 'Shown on your profile.')]));
    });
    await screen(sec, 'Settings / Reset', 'The system asks once more.', function () {
      const node = fullSheet('Settings', 'Settings', 'Done', settingsBody());
      add(node, at(rect('Scrim', 402, 874, 'scrim'), 0, 0));
      const reset = quiet('Reset');
      reset.findOne(function (n) { return n.name === 'Label'; }).fills = [paint('low')];
      add(node, at(box('Dialog', { dir: 'V', w: 320, gap: 16, pad: 20, radius: 26, fill: 'card' }, [
        stack('Words', 6, [txt('Reset local progress?', 'Body/Nav title', 'ink', { w: 'fill' }), txt("This can't be undone.", 'Body/Regular', 'muted', { w: 'fill' })]),
        stack('Actions', 8, [reset, quiet('Cancel')])]), 41, 340));
      return node;
    });
    await lightCopy(sec, 'Settings / List');
  });
  await link('Settings / List', 'Reset local progress', 'Settings / Reset');
  await link('Settings / List', 'Profile', 'Settings / Edit profile');
  await link('Settings / Reset', 'Cancel', 'Settings / List');
  await link('Settings / Edit profile', 'Done', 'Settings / List');
  await flow(canvas, 'Settings', 'Settings / List');
}

// ---------------------------------------------------------------- foundations page

async function buildFoundations(canvas) {
  await goTo(canvas, 'Foundations', 'Black and white. Gold belongs to the token; green, yellow and red to scores, difficulty and right or wrong. Every value here is a variable or a style.');
  await section(canvas, 'Colour', 2600, async function (sec) {
    const groups = {};
    COLORS.forEach(function (c) { const k = c[1].split('/')[0]; (groups[k] = groups[k] || []).push(c); });
    Object.keys(groups).forEach(function (k) {
      const rows = groups[k].map(function (c) {
        function sample(mode, v) {
          const s = box(mode, { dir: 'V', w: 96, h: 56, radius: 10, fill: c[0], stroke: 'line' }, []);
          if (mode === 'Light') s.setExplicitVariableModeForCollection(colorCollection, lightMode);
          return box(mode + ' sample', { dir: 'V', gap: 4 }, [s, txt(hex(v), 'Caption/Regular', 'muted')]);
        }
        return box(c[1], { dir: 'H', w: 'fill', gap: 16 }, [sample('Dark', c[2]), lightMode ? sample('Light', c[3]) : null,
          stack('Words', 2, [txt(c[1].split('/')[1], 'Body/Medium', 'ink'), txt(c[5], 'Caption/Regular', 'muted', { w: 'fill' }), c[4] ? txt(c[4], 'Caption/Regular', 'faint') : null])]);
      });
      show(sec, box(k, { dir: 'V', w: 520, gap: 16, pad: 24, radius: 16, fill: 'screen' }, rows), k, lightMode ? 'Dark, then light' : 'Dark');
    });
  });
  await section(canvas, 'Type', 2600, async function (sec) {
    const rows = TYPE.map(function (t) {
      const sample = t[1] > 40 ? (t[0] === 'Docs/Title' ? 'Cogni' : t[0] === 'Display/Countdown' ? '3' : '112') : t[1] > 30 && t[0] === 'Icon/Lettering' ? '3+4' : 'Train today';
      return box(t[0], { dir: 'H', w: 'fill', gap: 24, align: 'CENTER' }, [
        stack('Words', 2, [txt(t[0], 'Body/Medium', 'ink'), txt(FONT[t[2]].family + ' ' + t[2] + ', ' + t[1] + ' / ' + t[3], 'Caption/Regular', 'muted'), txt(t[5], 'Caption/Regular', 'faint', { w: 'fill' })], { w: 300 }),
        txt(sample, t[0], 'ink')]);
    });
    const half = 17;
    show(sec, box('Type, large', { dir: 'V', w: 760, gap: 24, pad: 24, radius: 16, fill: 'screen' }, rows.slice(0, half)), 'Display, titles, headings', 'Titles are regular weight. Numbers inside rings and arcs are bold.');
    show(sec, box('Type, small', { dir: 'V', w: 760, gap: 24, pad: 24, radius: 16, fill: 'screen' }, rows.slice(half)), 'Body, buttons, captions', 'Sentence case everywhere. No all-caps labels.');
  });
  await section(canvas, 'Spacing, radius, effects', 2600, async function (sec) {
    show(sec, box('Spacing', { dir: 'V', w: 360, gap: 12, pad: 24, radius: 16, fill: 'screen' }, SPACES.map(function (n) {
      return box('space/' + n, { dir: 'H', w: 'fill', gap: 16, align: 'CENTER' }, [txt('space/' + n, 'Small/Regular', 'ink', { w: 80 }), rect('Bar', n * 4, 12, 'muted')]);
    })), 'Spacing', 'Gaps and padding. Bars are drawn four times larger.');
    show(sec, box('Radius', { dir: 'H', wrap: true, w: 620, gap: 24, pad: 24, radius: 16, fill: 'screen' }, RADII.map(function (r) {
      return box(r[1], { dir: 'V', gap: 8, w: 120 }, [box('Sample', { dir: 'V', w: 120, h: 80, radius: r[0], fill: 'raised' }, []), txt(r[1], 'Small/Medium', 'ink'), txt(r[2], 'Caption/Regular', 'muted', { w: 'fill' })]);
    })), 'Radius', 'Continuous corners on everything but capsules.');
    show(sec, box('Effects', { dir: 'V', w: 560, gap: 24, pad: 32, radius: 16, fill: 'screen' }, EFFECTS.map(function (e) {
      const art = e[0].indexOf('Blur') === 0 ? txt('108', e[0].indexOf('small') > 0 ? 'Ring/Small number' : 'Display/Score', 'ink', { fx: e[0] })
        : setEffect(rect('Sample', 80, 48, e[0].indexOf('coin') > 0 ? 'gold' : 'glow4', 10), e[0]);
      return box(e[0], { dir: 'H', w: 'fill', gap: 32, align: 'CENTER' }, [box('Holder', { dir: 'V', w: 140, h: 80, align: 'CENTER', justify: 'CENTER' }, [art]), stack('Words', 2, [txt(e[0], 'Body/Medium', 'ink'), txt(e[2], 'Caption/Regular', 'muted', { w: 'fill' })])]);
    })), 'Effects', 'Local effect styles.');
    show(sec, box('Motion', { dir: 'V', w: 520, gap: 14, pad: 24, radius: 16, fill: 'screen' }, [
      ['Pick an unlock card', 'Snappy spring, 0.25 s'], ['Training arc fills', 'Ease out, 1.1 s after 0.15 s'], ['Goal reached', 'Spring 0.45 / 0.6, holds 0.65 s, fades 0.9 s'], ['Travelling light', 'Linear, one turn in 6 s'],
      ['Result rings', 'IQ 1.5 s, six rings 0.09 s apart, words at 1.5 s'], ['Result badge', 'Spring 0.5 / 0.55 after 0.35 s, one glint'], ['Button press', 'Ease out, 0.18 s'], ['Reduce Motion', 'Everything is shown finished']
    ].map(function (m) { return box(m[0], { dir: 'H', w: 'fill', gap: 16 }, [txt(m[0], 'Body/Medium', 'ink', { w: 180 }), txt(m[1], 'Body/Regular', 'muted', { w: 'fill' })]); })), 'Motion', 'For reference. Figma does not play these.');
  });
}

// ---------------------------------------------------------------- cover

async function buildCover(canvas) {
  await figma.setCurrentPageAsync(canvas.page);
  const list = PAGES.slice(1).map(function (p) { return txt(p, 'Docs/Heading', 'muted'); });
  const cover = box('Cover', { w: 1920, h: 1080, fill: 'screen', clip: true }, [
    at(box('Words', { dir: 'V', w: 620, gap: 32 }, [coin(120), stack('Title', 8, [txt('Cogni for iPhone', 'Docs/Title', 'ink'), txt('Design file: tokens, components and screens', 'Docs/Heading', 'muted', { w: 'fill' })]), stack('Contents', 6, list)]), 120, 200)
  ]);
  ['My brain / Result', 'Shop / 60 min picked', 'Exercises / All'].forEach(function (n, i) {
    if (!SCREENS[n]) return;
    const copy = SCREENS[n].clone();
    copy.name = 'Preview: ' + n;
    cover.appendChild(copy);
    copy.x = 770 + [0, 340, 680][i];
    copy.y = [190, 103, 190][i];
    copy.strokes = [paint('line')];
    copy.strokeWeight = 1;
  });
  if (SCREENS['Shop / 60 min picked']) {
    const front = cover.children.filter(function (n) { return n.name.indexOf('Shop') > 0; })[0];
    if (front) cover.appendChild(front);
  }
  canvas.page.appendChild(cover);
  await flush();
  cover.x = 0;
  // On its own page the cover sits at the top; on a shared page it goes above.
  cover.y = canvas.page.children.length > 1 ? -1080 - 200 : 0;
  try { await figma.setFileThumbnailNodeAsync(cover); } catch (e) { console.warn('[Cogni] No thumbnail: ' + e.message); }
  return cover;
}

// ---------------------------------------------------------------- run

async function alreadyMade() {
  const marked = figma.root.children.some(function (p) { return p.getPluginData(MARK) === '1'; });
  if (marked) return true;
  const sets = await figma.variables.getLocalVariableCollectionsAsync();
  return sets.some(function (s) { return s.name === 'Color' && s.modes[0].name === 'Dark'; });
}

async function run() {
  if (await alreadyMade()) {
    figma.notify('This file already has the Cogni design file. Nothing was changed. Run the plugin in a new file to make a fresh one.', { timeout: 8000 });
    return;
  }
  const started = Date.now();
  figma.notify('Building the Cogni design file. This takes a moment.', { timeout: 4000 });
  await pickFonts();
  const canvas = await makePages();
  makeVariables();
  makeStyles();

  await attempt('Foundations', function () { return buildFoundations(canvas.Foundations); });

  await attempt('Components', async function () {
    const c = canvas.Components;
    await goTo(c, 'Components', 'Change a component here and every screen follows. Descriptions name the Swift file each one comes from.');
    const parts = [buildIcons, buildTokens, buildControls, buildShopParts, buildScoreParts, buildListParts, buildCards, buildPlayParts, buildChrome];
    for (let i = 0; i < parts.length; i++) await parts[i](c);
  });
  await attempt('Shop', function () { return buildShop(canvas.Shop); });
  await attempt('My brain', function () { return buildBrain(canvas['My brain']); });
  await attempt('Exercises', function () { return buildExercises(canvas.Exercises); });
  await attempt('In play and results', function () { return buildPlay(canvas['In play and results']); });
  await attempt('Settings', function () { return buildSettings(canvas.Settings); });
  const cover = await attempt('Cover', function () { return buildCover(canvas.Cover); });
  if (cover) figma.viewport.scrollAndZoomIntoView([cover]);

  const count = Object.keys(C).length + ' components, ' + Object.keys(SCREENS).length + ' screens, ' + Math.round((Date.now() - started) / 1000) + ' s';
  if (problems.length) {
    figma.notify('Cogni: done with ' + problems.length + ' problem' + (problems.length === 1 ? '' : 's') + ' (' + count + '). First: ' + problems[0] + '. The rest are in the console.', { error: true, timeout: 20000 });
  } else {
    farewell = 'Cogni: done. ' + count + (lightMode ? '' : '. Dark only: this plan allows one variable mode') + '.';
    figma.notify(farewell, { timeout: 8000 });
  }
}

run().catch(function (error) {
  problem('Stopped', error);
  figma.notify('Cogni stopped: ' + (error && error.message ? error.message : error), { error: true, timeout: 20000 });
}).then(function () { figma.closePlugin(farewell); });
