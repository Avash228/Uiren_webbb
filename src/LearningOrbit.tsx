import { useEffect, useRef, useState } from "react";
import { content, Language } from "./siteContent";
import "./OrbitalScene.css";

const tracks = [
  { rx: 282, ry: 152, angle: -28, seconds: 96, labels: ["баламның баласы - жаным", "H₂O", "Печорин"], phases: [.04, .40, .72] },
  { rx: 266, ry: 176, angle: 36, seconds: -115, labels: ["class Cs_majors", "128√e980"], phases: [.22, .72] },
  { rx: 252, ry: 142, angle: 82, seconds: 132, labels: ["Art majors", "verbal"], phases: [.06, .56] },
  { rx: 306, ry: 188, angle: -10, seconds: -148, labels: ["planetary boundaries", "1 + 1 = 2", "Алаш"], phases: [.02, .38, .72] },
  { rx: 294, ry: 120, angle: -56, seconds: 168, labels: ["team furia", "Brilliant!"], phases: [.18, .68] },
];
const copy = {
  ru: { pause: "Остановить орбиты", play: "Продолжить движение", label: "Учебное пространство U1REN: оригинальный Ü, объёмные карточки и слова на пяти орбитах" },
  kz: { pause: "Орбиталарды тоқтату", play: "Қозғалысты жалғастыру", label: "U1REN оқу кеңістігі: түпнұсқа Ü, көлемді карточкалар және бес орбитадағы сөздер" },
  en: { pause: "Pause the orbits", play: "Resume motion", label: "The U1REN learning space: the original Ü, dimensional subject panels and words on five orbits" },
};
type Capsule = { x: number; y: number; radius: number };
const panels = [
  { x: 110, y: 155, w: 196, h: 180, angle: -8, radius: 18 },
  { x: 320, y: 300, w: 192, h: 192, angle: -12, radius: 48 },
  { x: 530, y: 290, w: 162, h: 152, angle: 9, radius: 18 },
  { x: 228.5, y: 498.5, w: 325, h: 89, angle: 0, radius: 18 },
];
function behindPanel(points: Capsule[]) {
  return points.some(point => panels.some(panel => {
    const angle = -panel.angle * Math.PI / 180;
    const px = point.x - panel.x, py = point.y - panel.y;
    const x = Math.abs(px * Math.cos(angle) - py * Math.sin(angle)) - panel.w / 2 + panel.radius;
    const y = Math.abs(px * Math.sin(angle) + py * Math.cos(angle)) - panel.h / 2 + panel.radius;
    const distance = Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - panel.radius;
    return distance < point.radius + 2;
  }));
}
const wordsTouch = (a: Capsule[], b: Capsule[], gap = 0) => a.some(p => b.some(q => Math.hypot(p.x - q.x, p.y - q.y) < p.radius + q.radius + gap));

// Arc-length lookup follows the same two SVG arcs as textPath. Layout and
// collision checks use these coordinates, without reading browser layout in
// the animation loop. The panels remain in front, as in the original scene.
const curves = tracks.map(track => {
  const rotation = track.angle * Math.PI / 180;
  const points: { x: number; y: number; distance: number; theta: number }[] = [];
  let distance = 0;
  for (let i = 0; i <= 720; i++) {
    const theta = i * Math.PI * 2 / 720;
    const x = -track.rx * Math.cos(theta), y = -track.ry * Math.sin(theta);
    const point = { x: 320 + x * Math.cos(rotation) - y * Math.sin(rotation), y: 300 + x * Math.sin(rotation) + y * Math.cos(rotation), distance: 0, theta };
    if (i) distance += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y);
    point.distance = distance;
    points.push(point);
  }
  return { points, length: distance };
});
function pointAt(track: number, offset: number) {
  const curve = curves[track];
  const target = ((offset % curve.length) + curve.length) % curve.length;
  let low = 0, high = curve.points.length - 1;
  while (high - low > 1) { const middle = (low + high) >> 1; if (curve.points[middle].distance < target) low = middle; else high = middle; }
  const a = curve.points[low], b = curve.points[high];
  const f = (target - a.distance) / (b.distance - a.distance || 1);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, theta: a.theta + (b.theta - a.theta) * f };
}
function wordShape(track: number, offset: number, width: number, size: number): Capsule[] {
  const count = Math.max(3, Math.ceil(width / (size * .4)));
  const rotation = tracks[track].angle * Math.PI / 180;
  return Array.from({ length: count }, (_, i) => {
    const p = pointAt(track, offset + width * (i + .5) / count);
    const dx = tracks[track].rx * Math.sin(p.theta), dy = -tracks[track].ry * Math.cos(p.theta);
    const tx = dx * Math.cos(rotation) - dy * Math.sin(rotation), ty = dx * Math.sin(rotation) + dy * Math.cos(rotation);
    const length = Math.hypot(tx, ty);
    return { x: p.x + ty / length * size * .32, y: p.y - tx / length * size * .32, radius: size * .53 };
  });
}
type MotionMap = { costs: number[]; total: number };
function makeMotionMap(track: number, width: number, size: number): MotionMap {
  const count = 360, length = curves[track].length;
  const weights = Array.from({ length: count }, (_, i) => behindPanel(wordShape(track, i / count * length, width, size)) ? .045 : 1);
  const costs = [0];
  for (let i = 0; i < count; i++) {
    let smooth = 0;
    for (let k = -4; k <= 4; k++) smooth += weights[(i + k + count) % count];
    costs.push(costs[i] + smooth / 9);
  }
  return { costs, total: costs[count] };
}
function arcPhase(map: MotionMap, timePhase: number) {
  const value = ((timePhase % 1) + 1) % 1 * map.total;
  let low = 0, high = map.costs.length - 1;
  while (high - low > 1) { const middle = (low + high) >> 1; if (map.costs[middle] < value) low = middle; else high = middle; }
  return (low + (value - map.costs[low]) / (map.costs[high] - map.costs[low])) / (map.costs.length - 1);
}
function timePhase(map: MotionMap, phase: number) {
  const index = (((phase % 1) + 1) % 1) * (map.costs.length - 1);
  const low = Math.floor(index), f = index - low;
  return (map.costs[low] * (1 - f) + map.costs[low + 1] * f) / map.total;
}

export function LearningOrbit({ language }: { language: Language }) {
  const text = content[language];
  const svg = useRef<SVGSVGElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const time = useRef(0);
  const startingPhases = useRef<number[] | null>(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(media?.matches));
    update(); media?.addEventListener?.("change", update);
    return () => media?.removeEventListener?.("change", update);
  }, []);
  useEffect(() => {
    const drawing = svg.current;
    if (!drawing) return;
    const paths = tracks.map((_, i) => drawing.querySelector<SVGPathElement>(`#learning-track-${i}`)!);
    if (typeof paths[0]?.getTotalLength !== "function") return;
    const lengths = paths.map(path => path.getTotalLength() / 2);
    const words = tracks.flatMap((track, i) => track.labels.map((_, j) => {
      const path = drawing.querySelectorAll<SVGTextPathElement>(`[data-track="${i}"]`)[j];
      return { path, element: path.parentElement! as unknown as SVGTextElement, track: i, phase: track.phases[j], width: 80, size: 18, map: { costs: [0, 1], total: 1 }, start: 0 };
    }));
    let visible = true, previous = 0, frame = 0, disposed = false;
    const measure = () => words.forEach(word => {
      word.width = word.element.getComputedTextLength();
      word.size = parseFloat(getComputedStyle(word.element).fontSize) || 18;
      word.map = makeMotionMap(word.track, word.width, word.size);
      word.start = timePhase(word.map, word.phase);
    });
    measure();
    // Pick a separated first frame, including when motion is reduced. Prefer
    // the original phase and move only initially occluded words to a free arc.
    const chooseFirstFrame = () => {
      const options = words.map((word, index) => ({ index, candidates: Array.from({ length: 120 }, (_, i) => {
        const phase = (word.phase + i / 120) % 1;
        const shape = wordShape(word.track, phase * lengths[word.track], word.width, word.size);
        return { phase, shape };
      }).filter(candidate => !behindPanel(candidate.shape)) }));
      options.sort((a, b) => a.candidates.length - b.candidates.length);
      const placed: Capsule[][] = [], phases = new Array<number>(words.length);
      let attempts = 0;
      const solve = (position: number): boolean => {
        if (position === options.length) return true;
        if (++attempts > 50000) return false;
        const option = options[position];
        for (const candidate of option.candidates) {
          if (placed.some(shape => wordsTouch(shape, candidate.shape, 12))) continue;
          placed.push(candidate.shape); phases[option.index] = candidate.phase;
          if (solve(position + 1)) return true;
          placed.pop();
        }
        return false;
      };
      if (solve(0)) words.forEach((word, i) => { word.phase = phases[i]; });
      words.forEach(word => { word.start = timePhase(word.map, word.phase); });
    };
    if (startingPhases.current) words.forEach((word, i) => { word.phase = startingPhases.current![i]; word.start = timePhase(word.map, word.phase); });
    else { chooseFirstFrame(); startingPhases.current = words.map(word => word.phase); }
    const render = () => {
      const candidates = words.map(word => {
        const track = tracks[word.track], length = lengths[word.track];
        const progress = word.start + (reduced ? 0 : time.current / (track.seconds * 1000));
        const offset = arcPhase(word.map, progress) * length;
        const future = arcPhase(word.map, progress + (reduced || paused ? 0 : .45 / track.seconds)) * length;
        const shape = wordShape(word.track, offset, word.width, word.size);
        const next = wordShape(word.track, future, word.width, word.size);
        const depth = Math.sin(pointAt(word.track, offset + word.width / 2).theta);
        const occluded = behindPanel(shape) || behindPanel(next);
        return { word, offset, shape, next, depth, show: !occluded };
      });
      const front: typeof candidates = [];
      [...candidates].sort((a, b) => b.word.track - a.word.track || b.depth - a.depth).forEach(candidate => {
        if (candidate.show && front.some(other => wordsTouch(candidate.shape, other.shape, 4) || wordsTouch(candidate.next, other.next, 4))) candidate.show = false;
        if (candidate.show) front.push(candidate);
      });
      candidates.forEach(candidate => {
        candidate.word.path.setAttribute("startOffset", String(candidate.offset));
        candidate.word.element.style.opacity = candidate.show ? "1" : "0";
        candidate.word.element.dataset.occluded = candidate.show ? "false" : "true";
      });
    };
    render();
    const refresh = () => { measure(); render(); };
    document.fonts?.ready.then(() => { if (!disposed) refresh(); });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refresh);
    resize?.observe(drawing);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer?.observe(drawing);
    const tick = (now: number) => {
      if (previous && visible && !document.hidden) time.current += Math.min(now - previous, 100);
      previous = now;
      if (visible) render();
      frame = requestAnimationFrame(tick);
    };
    if (!paused && !reduced) frame = requestAnimationFrame(tick);
    return () => { disposed = true; cancelAnimationFrame(frame); observer?.disconnect(); resize?.disconnect(); };
  }, [paused, reduced]);
  return <div className="learning-space learning-scene" ref={scene}
    onPointerMove={event => {
      if (event.pointerType !== "mouse" || reduced) return;
      const box = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty("--scene-x", `${(event.clientX - box.left - box.width / 2) / 90}deg`);
      event.currentTarget.style.setProperty("--scene-y", `${-(event.clientY - box.top - box.height / 2) / 110}deg`);
    }} onPointerLeave={event => { event.currentTarget.style.setProperty("--scene-x", "0deg"); event.currentTarget.style.setProperty("--scene-y", "0deg"); }}>
    <div className="orbital-stage">
      <svg ref={svg} className="learning-orbits" viewBox="0 0 640 600" role="img" aria-label={copy[language].label}>
        <defs>
          <linearGradient id="scene-core" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#245cd0" /><stop offset=".55" stopColor="#173d83" /><stop offset="1" stopColor="#102b58" /></linearGradient>
          <linearGradient id="scene-math" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#254c84" /><stop offset="1" stopColor="#0b1b3b" /></linearGradient>
          <linearGradient id="scene-language" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#1c4eaf" /><stop offset="1" stopColor="#10234d" /></linearGradient>
          <radialGradient id="scene-atmosphere"><stop stopColor="#1858bd" stopOpacity=".18" /><stop offset="1" stopColor="#1858bd" stopOpacity="0" /></radialGradient>
          <filter id="scene-shadow" x="-60%" y="-60%" width="220%" height="230%"><feDropShadow dx="0" dy="18" stdDeviation="20" floodColor="#020a20" floodOpacity=".42" /></filter>
          <filter id="scene-core-shadow" x="-80%" y="-80%" width="260%" height="260%"><feDropShadow dx="0" dy="8" stdDeviation="28" floodColor="#185ad9" floodOpacity=".24" /></filter>
          <mask id="scene-front-panels" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="600">
            <rect width="640" height="600" fill="white" />
            <rect x="-98" y="-90" width="196" height="180" rx="18" transform="translate(110 155) rotate(-8)" fill="black" />
            <rect x="-96" y="-96" width="192" height="192" rx="48" transform="translate(320 300) rotate(-12)" fill="black" />
            <rect x="-81" y="-76" width="162" height="152" rx="18" transform="translate(530 290) rotate(9)" fill="black" />
            <rect x="66" y="454" width="325" height="89" rx="18" fill="black" />
          </mask>
          {tracks.map((track, i) => {
            const lap = `M ${-track.rx} 0 a ${track.rx} ${track.ry} 0 1 1 ${track.rx * 2} 0 a ${track.rx} ${track.ry} 0 1 1 ${-track.rx * 2} 0`;
            return <path key={i} id={`learning-track-${i}`} d={`${lap} ${lap}`} />;
          })}
        </defs>
        <ellipse cx="320" cy="300" rx="268" ry="245" fill="url(#scene-atmosphere)" aria-hidden="true" />
        <g className="scene-caption" aria-hidden="true"><text x="32" y="24">Ü / SPACE</text><circle cx="502" cy="20" r="2.6" fill="#91b7ff" /><text x="514" y="24">{text.online}</text></g>
        <g mask="url(#scene-front-panels)">
          {tracks.map((track, i) => <g key={i} transform={`translate(320 300) rotate(${track.angle})`}>
            <ellipse rx={track.rx} ry={track.ry} className={`orbit-line scene-orbit-${i}`} />
            {track.labels.map((label, j) => <text key={label} className="orbit-word">
              <textPath href={`#learning-track-${i}`} data-track={i} startOffset={`${track.phases[j] * 50}%`}>{label}</textPath>
            </text>)}
          </g>)}
          <circle cx="485" cy="110" r="4.2" className="scene-satellite" /><circle cx="150" cy="410" r="2.5" className="scene-satellite" />
        </g>
        <g className="scene-core" transform="translate(320 300) rotate(-12)" filter="url(#scene-core-shadow)" aria-hidden="true">
          <rect x="-89" y="-89" width="178" height="178" rx="43" fill="url(#scene-core)" stroke="#537cce" strokeOpacity=".7" />
          <rect x="-79" y="-79" width="158" height="158" rx="35" fill="none" stroke="#84adff" strokeOpacity=".22" />
          <g transform="rotate(12)"><image href="/Uiren_webbb/media/project/u-symbol.png" x="-36" y="-53" width="72" height="106" /></g>
        </g>
        <g className="scene-subject scene-math" transform="translate(110 155) rotate(-8)" filter="url(#scene-shadow)" aria-hidden="true">
          <rect x="-90" y="-82" width="180" height="164" rx="15" fill="url(#scene-math)" stroke="#4c6fa5" strokeOpacity=".6" />
          <text className="scene-subtitle" x="-69" y="-48">01 / {text.subjectGroups[1]}</text>
          <text className="scene-equation" x="-69" y="11">x² + y² = <tspan fill="#9bbfff">∞</tspan></text>
          <text className="scene-panel-label" x="-69" y="59">{text.subjects[1]}</text><text className="scene-arrow" x="54" y="59">↗</text>
        </g>
        <g className="scene-subject scene-language" transform="translate(530 290) rotate(9)" filter="url(#scene-shadow)" aria-hidden="true">
          <rect x="-71" y="-66" width="142" height="132" rx="14" fill="url(#scene-language)" stroke="#4772bd" strokeOpacity=".65" />
          <text className="scene-type-letters" x="-48" y="-3">A<tspan fill="#a5c8ff" dx="-6">Ә</tspan><tspan dx="-6">a</tspan></text>
          <text className="scene-panel-label" x="-48" y="45">{text.subjectGroups[0]}</text><text className="scene-arrow" x="41" y="45">↗</text>
        </g>
        <g className="scene-mentor" transform="translate(78 468)" filter="url(#scene-shadow)" aria-hidden="true">
          <rect width="301" height="62" rx="13" fill="#10284d" fillOpacity=".97" stroke="#3f649c" />
          <circle cx="32" cy="31" r="18" fill="#2359ae" /><text x="21" y="39" className="scene-mentor-arrow">↗</text>
          <text x="63" y="26" className="scene-mentor-title">{text.individual}</text><text x="63" y="44" className="scene-mentor-description">{text.support}</text>
          <circle cx="278" cy="31" r="8" fill="none" stroke="#738fbd" /><path d="m274 31 3 3 5-6" fill="none" stroke="#b8d4ff" strokeWidth="1.2" />
        </g>
        <g className="scene-footer" aria-hidden="true"><path d="M32 577h25" stroke="#4d6f9b" /><text x="70" y="581">{text.knowledge}</text></g>
      </svg>
    </div>
    {!reduced && <button className="orbit-control" onClick={() => setPaused(!paused)} aria-pressed={paused}><span aria-hidden="true">{paused ? "▷" : "Ⅱ"}</span>{paused ? copy[language].play : copy[language].pause}</button>}
  </div>;
}
