/* 3.0 demo scoring engine. Pure data + grid; no DOM. */
(function (root) {
  'use strict';

  function prepCondition(cond, idx) {
    const out = { ...cond };
    if (cond.kind === 'area' || cond.kind === 'sum') {
      out.groups = cond.groups.map(g => g.map(t => idx[t]));
    } else if (cond.kind === 'or') {
      out.options = cond.options.map(o => prepCondition(o, idx));
    } else if (cond.kind === 'edge') {
      out.left = cond.left.map(t => idx[t]);
      out.right = cond.right.map(t => idx[t]);
    } else if (cond.kind === 'patch') {
      out.types = cond.types.map(t => idx[t]);
    } else if (cond.kind === 'distance') {
      out.left = cond.left.map(t => idx[t]);
      out.right = cond.right.map(t => idx[t]);
    }
    return out;
  }

  class IslandEngine {
    constructor(data) {
      function tune(cond){
        const c={...cond};
        if(c.options)c.options=c.options.map(tune);
        if(c.value>=5 && (c.kind==='patch'||c.kind==='edge'||c.op==='≥')){
          c.value=Math.ceil(c.value/2);
          c.text=c.text?.replace(/≥\d+/, '≥'+c.value);
        }
        return c;
      }
      this.data = data;
      this.typeKeys = Object.keys(data.types);
      this.typeIndex = Object.fromEntries(this.typeKeys.map((k, i) => [k, i]));
      this.T = this.typeKeys.length;
      this.typeMeta = data.types;
      this.areaTypes = this.typeKeys.filter((k, i) => data.types[k].measure === 'area').map(k => this.typeIndex[k]);
      this.countTypes = this.typeKeys.filter((k, i) => data.types[k].measure === 'count').map(k => this.typeIndex[k]);
      this.lengthTypes = this.typeKeys.filter((k, i) => data.types[k].measure === 'length').map(k => this.typeIndex[k]);
      this.tidalIndex = this.typeIndex.tidal;
      this.houseIndex = this.typeIndex.house;
      this.lampIndex = this.typeIndex.lamp;
      this.invalid = 255;
      this.typeAlias = new Int16Array(this.T).fill(-1);
      for (const key of this.typeKeys) {
        const target = data.types[key]?.scoreAs;
        if (target && this.typeIndex[target] != null) {
          this.typeAlias[this.typeIndex[key]] = this.typeIndex[target];
        }
      }
      // Additional cover or food from a different material group.
      const companions={
        SHW005:['deadwood',1], SHW009:['mud',6], SHW011:['flower',4],
        SHW012:['shrub',8], SHW019:['paddy',8], SHW022:['broadleaf',9],
        SHW023:['leaf',4], SHW025:['fresh',5], SHW026:['rock',1],
        SHW028:['flower',4], SHW029:['leaf',4], SHW030:['shrub',5],
        SHW034:['shrub',5], SHW037:['shrub',5], SHW039:['dryfarm',8],
        SHW041:['leaf',4], SHW044:['broadleaf',9], SHW045:['fresh',5]
      };
      const gatesFor=sp=>{
        const rules=sp.gates.map(tune);
        if(companions[sp.id]){
          const [key,value]=companions[sp.id];
          rules.push({kind:'area',groups:[[key]],op:'≥',value,text:data.types[key].name+'≥'+value});
        }
        return rules.map(c=>prepCondition(c,this.typeIndex));
      };
      this.prepared = data.species.map(sp => ({
        ...sp,
        c: sp.c.map(c => prepCondition(c, this.typeIndex)),
        f: sp.f.map(c => prepCondition(c, this.typeIndex)),
        r: sp.r.map(c => prepCondition(c, this.typeIndex)),
        s: sp.s.map(c => prepCondition(c, this.typeIndex)),
        gates: gatesFor(sp),
        coreTypes: sp.coreTypes.map(k => this.typeIndex[k]),
      }));
    }

    analyze(grid, size, extras = null, preserveTides = false) {
      const N = size * size;
      const T = this.T;
      const raw = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const t = grid[i];
        raw[i] = (t < this.typeAlias.length && this.typeAlias[t] >= 0) ? this.typeAlias[t] : t;
      }

      // Tidal water counts only when it is connected to the sea (grid edge).
      const tidal = this.tidalIndex;
      const visited = new Uint8Array(N);
      const q = new Int32Array(N);
      let head = 0, tail = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (x !== 0 && x !== size - 1 && y !== 0 && y !== size - 1) continue;
          const i = y * size + x;
          if (raw[i] === tidal) {
            visited[i] = 1;
            q[tail++] = i;
          }
        }
      }
      while (head < tail) {
        const i = q[head++];
        const x = i % size, y = (i / size) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const j = ny * size + nx;
          if (!visited[j] && raw[j] === tidal) {
            visited[j] = 1;
            q[tail++] = j;
          }
        }
      }
      for (let i = 0; i < N; i++) {
        if (!preserveTides && raw[i] === tidal && !visited[i]) raw[i] = this.invalid;
      }

      const count = new Int32Array(T);
      const eff = new Int32Array(T);
      const positions = Array.from({ length: T }, () => []);
      for (let i = 0; i < N; i++) {
        const t = raw[i];
        if (t === this.invalid) continue;
        count[t]++;
        positions[t].push(i);
      }
      // Multi-storey planting: each extra layer adds its own type to the
      // cell's habitat counts while the primary layer stays in place.
      const extraLayers = [];
      if (Array.isArray(extras)) {
        for (const layer of extras) {
          if (!layer) continue;
          const normalized = new Int16Array(N).fill(-1);
          let used = false;
          for (let i = 0; i < N; i++) {
            if (raw[i] === this.invalid) continue;
            const source = Number(layer[i]);
            if (!Number.isInteger(source) || source < 0 || source >= T) continue;
            const t = this.typeAlias[source] >= 0 ? this.typeAlias[source] : source;
            if (t === raw[i] || normalized[i] !== -1 || extraLayers.some(other => other[i] === t)) continue;
            normalized[i] = t;
            count[t]++;
            positions[t].push(i);
            used = true;
          }
          if (used) extraLayers.push(normalized);
        }
      }
      // Small plantings contribute immediately. Patch gates still require connectivity.
      eff.set(count);

      const edges = new Int32Array(T * T);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const a = raw[i];
          if (a === this.invalid) continue;
          if (x + 1 < size) {
            const b = raw[i + 1];
            if (b !== this.invalid) {
              edges[a * T + b]++;
              edges[b * T + a]++;
            }
          }
          if (y + 1 < size) {
            const b = raw[i + size];
            if (b !== this.invalid) {
              edges[a * T + b]++;
              edges[b * T + a]++;
            }
          }
        }
      }

      // Extra layers also take part in adjacency. The base-base edges were
      // already counted above, so only pairs involving a stacked layer are
      // added here.
      if (extraLayers.length) {
        const addEdges = (i, j) => {
          const baseA = raw[i], baseB = raw[j];
          if (baseA === this.invalid || baseB === this.invalid) return;
          for (const layerA of extraLayers) {
            const a = layerA[i];
            if (a < 0) continue;
            edges[a * T + baseB]++; edges[baseB * T + a]++;
            for (const layerB of extraLayers) {
              const b = layerB[j];
              if (b < 0) continue;
              edges[a * T + b]++; edges[b * T + a]++;
            }
          }
          for (const layerB of extraLayers) {
            const b = layerB[j];
            if (b < 0) continue;
            edges[baseA * T + b]++; edges[b * T + baseA]++;
          }
        };
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const i = y * size + x;
            if (x + 1 < size) addEdges(i, i + 1);
            if (y + 1 < size) addEdges(i, i + size);
          }
        }
      }
      const nearestHouse = this.distanceField(raw, size, this.houseIndex);
      const nearestLamp = this.distanceField(raw, size, this.lampIndex);
      return {
        raw, size, count, eff, positions, edges, extra: extraLayers, nearestHouse, nearestLamp,
        getGroupMeasure: (types) => {
          let v = 0;
          for (const t of types) v += eff[t];
          return v;
        },
      };
    }

    distanceField(raw, size, sourceType) {
      const N = size * size;
      const dist = new Int32Array(N);
      dist.fill(1e9);
      const q = new Int32Array(N);
      let head = 0, tail = 0;
      for (let i = 0; i < N; i++) {
        if (raw[i] === sourceType) {
          dist[i] = 0;
          q[tail++] = i;
        }
      }
      while (head < tail) {
        const i = q[head++];
        const x = i % size, y = (i / size) | 0;
        const nd = dist[i] + 1;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const j = ny * size + nx;
          if (dist[j] > nd) {
            dist[j] = nd;
            q[tail++] = j;
          }
        }
      }
      return dist;
    }

    groupMeasure(m, types) {
      let total = 0;
      for (const t of types) total += m.eff[t];
      return total;
    }

    largestPatch(m, types, include = null, onPatch = null) {
      const size = m.size;
      const N = size * size;
      const seen = new Uint8Array(N);
      const inSet = new Uint8Array(this.T);
      for (const t of types) inSet[t] = 1;
      const hasType = i => {
        if (include && !include(i)) return false;
        if (inSet[m.raw[i]]) return true;
        if (!m.extra?.length) return false;
        for (const layer of m.extra) {
          const t = layer[i];
          if (t >= 0 && inSet[t]) return true;
        }
        return false;
      };
      let best = 0;
      const q = new Int32Array(N);
      for (let i = 0; i < N; i++) {
        if (seen[i] || !hasType(i)) continue;
        let h = 0, tail = 0;
        q[tail++] = i;
        seen[i] = 1;
        let area = 0;
        while (h < tail) {
          const cur = q[h++];
          area++;
          const x = cur % size, y = (cur / size) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
            const j = ny * size + nx;
            if (!seen[j] && hasType(j)) {
              seen[j] = 1;
              q[tail++] = j;
            }
          }
        }
        if (onPatch) onPatch(q.subarray(0, tail));
        if (area > best) best = area;
      }
      return best;
    }

    minDistanceToTypes(m, dist, types) {
      let best = 1e9;
      for (const t of types) {
        const pos = m.positions[t];
        if (!pos) continue;
        for (const p of pos) {
          if (dist[p] < best) best = dist[p];
        }
      }
      return best;
    }

    badgerForest(m, sp) {
      if (m.badgerForest) return m.badgerForest;
      const patch = sp.gates.find(g => g.kind === 'patch');
      const radius = sp.gates.find(g => g.kind === 'human').radius;
      const sites = new Uint8Array(m.raw.length);
      const area = this.largestPatch(m, patch.types, i => m.nearestHouse[i] > radius, cells => {
        if (cells.length >= patch.value) for (const i of cells) sites[i] = 1;
      });
      return m.badgerForest = {sites, area, target:patch.value, radius};
    }

    quietWood(sp, m) {
      if(typeof sp.coreTypes[0]==='string')sp=this.prepared.find(p=>p.id===sp.id);
      if(sp.id==='SHW003') return this.badgerForest(m,sp);
      const gate=sp.gates.find(g=>g.kind==='human' && g.mode==='far');
      if(!gate)return null;
      const cache=m.quietWoods ||= new Map();
      if(cache.has(sp.id))return cache.get(sp.id);
      const target=sp.gates.find(g=>g.kind==='area').value;
      const sites=new Uint8Array(m.raw.length);
      let area=0;
      for(const t of sp.coreTypes)for(const i of m.positions[t]){
        if(!sites[i] && m.nearestHouse[i]>gate.radius){sites[i]=1;area++}
      }
      const wood={sites,area,target,radius:gate.radius};
      cache.set(sp.id,wood);
      return wood;
    }

    coreDistance(sp, m) {
      if (!sp.coreTypes.length) return 1e9;
      return this.minDistanceToTypes(m, m.nearestHouse, sp.coreTypes);
    }

    edgeCount(m, left, right) {
      const T = this.T;
      let total = 0;
      for (const a of left) for (const b of right) total += m.edges[a * T + b];
      return total;
    }

    evalCondition(cond, m, sp, residents) {
      const kind = cond.kind;
      if (kind === 'always') return { sat: 1, actual: 1, target: 1, pass: true };
      if (kind === 'host') {
        const pass = residents.has(cond.hostId);
        return { sat: pass ? 1 : 0, actual: pass ? 1 : 0, target: 1, pass };
      }
      if (kind === 'human') {
        const wood=this.quietWood(sp,m);
        if (wood) {
          const {area, target} = wood;
          const pass = area >= target;
          return {sat: Number(pass), actual:area, target, pass, quietForest:true};
        }
        const d = this.coreDistance(sp, m);
        const pass = sp.coreTypes.some(t=>m.positions[t]?.length) && (cond.mode === 'near' ? d <= cond.radius : d > cond.radius);
        return { sat: pass ? 1 : 0, actual: d, target: cond.radius, pass, mode: cond.mode, core: true };
      }
      if (kind === 'distance') {
        let field, source;
        if (cond.left.includes(this.houseIndex)) {
          field = m.nearestHouse;
        } else if (cond.left.includes(this.lampIndex)) {
          field = m.nearestLamp;
        } else {
          return { sat: 0, actual: 1e9, target: cond.value, pass: false };
        }
        const d = this.minDistanceToTypes(m, field, cond.right);
        const pass = d < 1e9 && (cond.op === '≤' ? d <= cond.value : d >= cond.value);
        return { sat: pass ? 1 : 0, actual: d, target: cond.value, pass };
      }
      if (kind === 'edge') {
        const actual = this.edgeCount(m, cond.left, cond.right);
        const ratio = Math.min(1, actual / cond.value);
        return { sat: ratio, actual, target: cond.value, pass: actual >= cond.value };
      }
      if (kind === 'patch') {
        const actual = this.largestPatch(m, cond.types);
        const ratio = Math.min(1, actual / cond.value);
        return { sat: ratio, actual, target: cond.value, pass: actual >= cond.value };
      }
      if (kind === 'or') {
        let best = { sat: 0, actual: 0, target: cond.value, pass: false };
        for (const o of cond.options) {
          const r = this.evalCondition(o, m, sp, residents);
          if (r.sat > best.sat) best = r;
        }
        return best;
      }
      // area or sum
      let actual = 0;
      for (const g of cond.groups) actual += this.groupMeasure(m, g);
      const ratio = cond.op === '≥' ? Math.min(1, actual / cond.value) : (actual <= cond.value ? 1 : 0);
      const pass = cond.op === '≥' ? actual >= cond.value : actual <= cond.value;
      return { sat: ratio, actual, target: cond.value, pass };
    }

    evalGroup(conds, m, sp, residents) {
      if (!conds.length) return { score: 0, details: [] };
      const details = conds.map(c => {
        const r = this.evalCondition(c, m, sp, residents);
        return { text: c.text, sat: r.sat, actual: r.actual, target: r.target,
                 pass: r.pass, kind: c.kind, raw: c };
      });
      return { score: details.reduce((a, d) => a + d.sat, 0) / details.length, details };
    }

    evaluateSpecies(sp, m, residents) {
      const c = this.evalGroup(sp.c, m, sp, residents);
      const f = this.evalGroup(sp.f, m, sp, residents);
      const r = this.evalGroup(sp.r, m, sp, residents);
      const s = this.evalGroup(sp.s, m, sp, residents);
      const gates = sp.gates.map(g => {
        const rr = this.evalCondition(g, m, sp, residents);
        return { text: g.text, pass: rr.pass, actual: rr.actual, target: rr.target };
      });
      const gatePass = gates.every(g => g.pass);
      const total = 40 * c.score + 20 * f.score + 25 * r.score + 15 * s.score;
      const tier = this.data.tiers[sp.tier];
      const threshold=tier.threshold-(sp.tier==='B'?14:20);
      const upper=sp.gates.some(g=>g.kind==='distance'||g.kind==='human')?101:{D:95,C:97,B:99,A:101}[sp.tier];
      const eligible = gatePass && total >= threshold && total < upper;
      return {
        upper, id: sp.id, c, f, r, s, gates, gatePass, total,
        threshold,
        eligible,
        passed: eligible,
      };
    }

    evaluateAll(grid, size, residents, extras = null) {
      const m = this.analyze(grid, size, extras);
      const results = {};
      for (const sp of this.prepared) results[sp.id] = this.evaluateSpecies(sp, m, residents);
      return { metrics: m, results };
    }
  }

  const api = { IslandEngine };
  root.IslandEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
