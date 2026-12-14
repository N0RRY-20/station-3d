import type { CrossingId, InspectableRef, SwitchId } from '../core/types';
import type { StreetRobotsHandle } from '../scene/streetRobots';
import type { SimulationEngine } from '../simulation/simulationEngine';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export class RailwayMapPanel {
  readonly root: HTMLDivElement;
  private sim: SimulationEngine;
  private streetRobots?: StreetRobotsHandle;
  private onSelect: (ref: InspectableRef) => void;
  private onClose: () => void;

  private overlays = new Map<string, SVGPathElement>();
  private signalDots = new Map<string, SVGCircleElement>();
  private signalHalos = new Map<string, SVGCircleElement>();
  private switchDiamonds = new Map<SwitchId, SVGPolygonElement>();
  private crossingBoxes = new Map<CrossingId, SVGRectElement>();
  private trainMarkers = new Map<string, { group: SVGGElement; circle: SVGCircleElement }>();
  private robotMarkers = new Map<string, { group: SVGGElement; circle: SVGCircleElement }>();

  constructor(
    sim: SimulationEngine,
    onSelect: (ref: InspectableRef) => void,
    onClose: () => void,
    streetRobots?: StreetRobotsHandle,
  ) {
    this.sim = sim;
    this.streetRobots = streetRobots;
    this.onSelect = onSelect;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'se-panel se-railway-map se-hidden';
    this.root.dataset.interactive = 'true';

    // Header
    const header = document.createElement('div');
    header.className = 'se-panel-header se-map-header';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'se-panel-title-wrap';
    titleWrap.innerHTML = `
      <div class="se-panel-eyebrow">LIVE DISPATCH SCHEMATIC</div>
      <h3 class="se-panel-title">Silicon Express Network</h3>
    `;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'se-icon-close';
    closeBtn.title = 'Close railway map';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.onClose());

    header.append(titleWrap, closeBtn);
    this.root.appendChild(header);

    // Interactive SVG Schematic
    const svg = svgEl('svg', {
      viewBox: '0 0 380 215',
      class: 'se-map-svg',
      role: 'img',
      'aria-label': 'Interactive miniature railway track schematic',
    });

    // Subtle background grid
    const grid = svgEl('g', { class: 'se-map-grid' });
    for (let x = 20; x <= 360; x += 28) {
      grid.appendChild(svgEl('line', { x1: x, y1: 10, x2: x, y2: 205 }));
    }
    for (let y = 20; y <= 200; y += 28) {
      grid.appendChild(svgEl('line', { x1: 12, y1: y, x2: 368, y2: y }));
    }
    svg.appendChild(grid);

    // Base tracks + overlay tracks
    const groundLayer = svgEl('g');
    const elevatedShadowLayer = svgEl('g');
    const elevatedLayer = svgEl('g');
    const overlayLayer = svgEl('g');

    for (const edge of this.sim.network.edges.values()) {
      const d = this.sim.network.buildSvgPath(edge.def.id);
      if (edge.def.level === 'elevated') {
        elevatedShadowLayer.appendChild(svgEl('path', { d, class: 'se-track-elevated-shadow' }));
        elevatedLayer.appendChild(svgEl('path', { d, class: 'se-track-elevated' }));
      } else if (edge.def.level === 'siding') {
        groundLayer.appendChild(svgEl('path', { d, class: 'se-track-siding' }));
      } else {
        groundLayer.appendChild(svgEl('path', { d, class: 'se-track-ground' }));
      }

      const ov = svgEl('path', { d, class: 'se-track-overlay' });
      overlayLayer.appendChild(ov);
      this.overlays.set(edge.def.id, ov);
    }

    svg.append(groundLayer, elevatedShadowLayer, elevatedLayer, overlayLayer);

    // Stations
    const stnLayer = svgEl('g');
    for (const stn of this.sim.network.stations) {
      const [sx, sy] = this.sim.network.projectToSvg(stn.position[0], stn.position[2]);
      const g = svgEl('g', { class: 'se-map-clickable' });
      const w = 26;
      const h = 12;
      g.appendChild(
        svgEl('rect', {
          x: sx - w / 2,
          y: sy - h / 2,
          width: w,
          height: h,
          rx: 2.5,
          class: stn.level === 'elevated' ? 'se-map-stn-box-el' : 'se-map-stn-box',
        }),
      );
      const label = svgEl('text', {
        x: sx,
        y: sy + 2.5,
        'text-anchor': 'middle',
        class: 'se-map-stn-label',
      });
      label.textContent = stn.shortCode;
      g.appendChild(label);
      g.addEventListener('click', () =>
        this.onSelect({
          kind: 'station',
          id: stn.id,
          title: stn.name,
          subtitle: 'Station platform',
        }),
      );
      stnLayer.appendChild(g);
    }
    svg.appendChild(stnLayer);

    // Crossings
    const crLayer = svgEl('g');
    for (const cr of this.sim.crossings.values()) {
      const [cx, cy] = this.sim.network.projectToSvg(cr.position[0], cr.position[2]);
      const box = svgEl('rect', {
        x: cx - 5.5,
        y: cy - 5.5,
        width: 11,
        height: 11,
        rx: 2,
        class: 'se-map-crossing-box se-map-clickable',
      });
      box.addEventListener('click', () =>
        this.onSelect({
          kind: 'crossing',
          id: cr.id,
          title: cr.label,
          subtitle: 'Pedestrian crossing',
        }),
      );
      crLayer.appendChild(box);
      this.crossingBoxes.set(cr.id, box);
    }
    svg.appendChild(crLayer);

    // Switches
    const swLayer = svgEl('g');
    for (const sw of this.sim.switches.values()) {
      const [sx, sy] = this.sim.network.projectToSvg(sw.position[0], sw.position[2]);
      const pts = `${sx},${sy - 6} ${sx + 6},${sy} ${sx},${sy + 6} ${sx - 6},${sy}`;
      const poly = svgEl('polygon', {
        points: pts,
        class: 'se-map-switch-diamond se-map-clickable',
      });
      poly.addEventListener('click', () =>
        this.onSelect({
          kind: 'switch',
          id: sw.id,
          title: `${sw.id} — ${sw.label}`,
          subtitle: 'Track turnout',
        }),
      );
      swLayer.appendChild(poly);
      this.switchDiamonds.set(sw.id, poly);
    }
    svg.appendChild(swLayer);

    // Signals
    const sigLayer = svgEl('g');
    for (const sig of this.sim.signals.values()) {
      const [sx, sy] = this.sim.network.projectToSvg(sig.position[0], sig.position[2]);
      const g = svgEl('g', {
        class: 'se-map-signal-node se-map-clickable',
        tabindex: 0,
      });
      const halo = svgEl('circle', { cx: sx, cy: sy, r: 6.5, class: 'se-map-signal-halo' });
      const dot = svgEl('circle', { cx: sx, cy: sy, r: 3.4, class: 'se-map-signal-dot' });
      g.append(halo, dot);
      const selectSig = () =>
        this.onSelect({
          kind: 'signal',
          id: sig.id,
          title: sig.label,
          subtitle: 'Block interlocking signal',
        });
      g.addEventListener('click', selectSig);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectSig();
        }
      });
      sigLayer.appendChild(g);
      this.signalHalos.set(sig.id, halo);
      this.signalDots.set(sig.id, dot);
    }
    svg.appendChild(sigLayer);

    // Trains
    const trainLayer = svgEl('g');
    for (const train of this.sim.trains.values()) {
      const g = svgEl('g', { class: 'se-map-clickable' });
      const circle = svgEl('circle', {
        cx: 0,
        cy: 0,
        r: 7.5,
        class: 'se-map-train-dot',
        'data-service': train.config.serviceType,
      });
      const label = svgEl('text', {
        x: 0,
        y: 2.5,
        'text-anchor': 'middle',
        class: 'se-map-train-label',
      });
      label.textContent = train.config.id.replace('TRN-', '');
      g.append(circle, label);
      g.addEventListener('click', () =>
        this.onSelect({
          kind: 'train',
          id: train.config.id,
          title: train.config.name,
          subtitle: train.config.shortCode,
        }),
      );
      trainLayer.appendChild(g);
      this.trainMarkers.set(train.config.id, { group: g, circle });
    }
    svg.appendChild(trainLayer);

    // Street Robots
    const robotLayer = svgEl('g');
    if (this.streetRobots) {
      for (const bot of this.streetRobots.getRobots()) {
        const g = svgEl('g', { class: 'se-map-clickable' });
        const circle = svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 6.2,
          class: 'se-map-robot-dot',
        });
        const label = svgEl('text', {
          x: 0,
          y: 2.2,
          'text-anchor': 'middle',
          class: 'se-map-robot-label',
        });
        label.textContent = bot.id.replace('BOT-0', 'R');
        g.append(circle, label);
        g.addEventListener('click', () =>
          this.onSelect({
            kind: 'robot',
            id: bot.id,
            title: bot.name,
            subtitle: `${bot.district} • NORRY 3D Robot`,
          }),
        );
        robotLayer.appendChild(g);
        this.robotMarkers.set(bot.id, { group: g, circle });
      }
    }
    svg.appendChild(robotLayer);
    this.root.appendChild(svg);

    // Legend footer
    const legend = document.createElement('div');
    legend.className = 'se-map-legend';
    legend.innerHTML = `
      <span class="se-legend-item"><span class="se-swatch se-swatch-ground"></span>Ground</span>
      <span class="se-legend-item"><span class="se-swatch se-swatch-elevated"></span>Viaduct</span>
      <span class="se-legend-item"><span class="se-swatch se-swatch-occupied"></span>Occupied</span>
      <span class="se-legend-item"><span class="se-swatch se-swatch-signal"></span>Signal</span>
      <span class="se-legend-item"><span class="se-swatch se-swatch-crossing"></span>Crossing</span>
      <span class="se-legend-item"><span class="se-swatch se-swatch-robot"></span>Robot</span>
    `;
    this.root.appendChild(legend);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('se-hidden', !visible);
  }

  update(selected: InspectableRef | null): void {
    if (this.root.classList.contains('se-hidden')) return;

    const occupied = this.sim.getOccupiedEdges();
    const reserved = this.sim.getReservedEdges();

    for (const [edgeId, path] of this.overlays.entries()) {
      if (occupied.has(edgeId)) {
        path.setAttribute('data-state', 'occupied');
      } else if (reserved.has(edgeId)) {
        path.setAttribute('data-state', 'reserved');
      } else {
        path.removeAttribute('data-state');
      }
    }

    for (const [sigId, sig] of this.sim.signals.entries()) {
      this.signalDots.get(sigId)?.setAttribute('data-aspect', sig.aspect);
      this.signalHalos
        .get(sigId)
        ?.setAttribute(
          'data-selected',
          selected?.kind === 'signal' && selected.id === sigId ? 'true' : 'false',
        );
    }

    for (const [swId, sw] of this.sim.switches.entries()) {
      const poly = this.switchDiamonds.get(swId);
      if (!poly) continue;
      poly.setAttribute('data-branch', sw.branch);
      poly.setAttribute(
        'data-selected',
        selected?.kind === 'switch' && selected.id === swId ? 'true' : 'false',
      );
    }

    for (const [crId, cr] of this.sim.crossings.entries()) {
      const box = this.crossingBoxes.get(crId);
      if (!box) continue;
      box.setAttribute('data-active', cr.phase !== 'rail_permitted' ? 'true' : 'false');
      box.setAttribute(
        'data-selected',
        selected?.kind === 'crossing' && selected.id === crId ? 'true' : 'false',
      );
    }

    for (const [trainId, train] of this.sim.trains.entries()) {
      const marker = this.trainMarkers.get(trainId);
      if (!marker) continue;
      const [tx, ty] = this.sim.network.projectToSvg(
        train.worldPosition[0],
        train.worldPosition[2],
      );
      marker.group.setAttribute('transform', `translate(${tx}, ${ty})`);
      marker.circle.setAttribute(
        'data-selected',
        selected?.kind === 'train' && selected.id === trainId ? 'true' : 'false',
      );
    }

    if (this.streetRobots) {
      for (const bot of this.streetRobots.getRobots()) {
        const marker = this.robotMarkers.get(bot.id);
        if (!marker) continue;
        const [rx, ry] = this.sim.network.projectToSvg(bot.worldX, bot.worldZ);
        marker.group.setAttribute('transform', `translate(${rx}, ${ry})`);
        marker.circle.setAttribute(
          'data-selected',
          selected?.kind === 'robot' && selected.id === bot.id ? 'true' : 'false',
        );
      }
    }
  }
}
