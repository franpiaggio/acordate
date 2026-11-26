/* Music theory: notes, chord qualities, detection, voicing search, fingering. */
(function () {
  const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const ALIASES = { 'Db': 1, 'D#': 3, 'Gb': 6, 'G#': 8, 'A#': 10, 'Cb': 11, 'B#': 0, 'E#': 5, 'Fb': 4 };

  const INSTRUMENTS = {
    guitar: { label: 'Guitarra', strings: ['E', 'A', 'D', 'G', 'B', 'e'], midi: [40, 45, 50, 55, 59, 64], span: 4, bassRoot: true, minPlayed: 4 },
    ukulele: { label: 'Ukelele', strings: ['G', 'C', 'E', 'A'], midi: [67, 60, 64, 69], span: 4, bassRoot: false, minPlayed: 4 },
  };

  // Ordered by how common they are; the order also breaks ties in detection.
  const QUALITIES = [
    { id: '', label: 'Mayor', iv: [0, 4, 7] },
    { id: 'm', label: 'Menor', iv: [0, 3, 7] },
    { id: '7', label: '7', iv: [0, 4, 7, 10] },
    { id: 'm7', label: 'm7', iv: [0, 3, 7, 10] },
    { id: 'maj7', label: 'maj7', iv: [0, 4, 7, 11] },
    { id: 'sus2', label: 'sus2', iv: [0, 2, 7] },
    { id: 'sus4', label: 'sus4', iv: [0, 5, 7] },
    { id: '5', label: '5', iv: [0, 7] },
    { id: 'add9', label: 'add9', iv: [0, 2, 4, 7] },
    { id: '6', label: '6', iv: [0, 4, 7, 9] },
    { id: 'm6', label: 'm6', iv: [0, 3, 7, 9] },
    { id: '9', label: '9', iv: [0, 2, 4, 7, 10] },
    { id: '7sus4', label: '7sus4', iv: [0, 5, 7, 10] },
    { id: 'dim', label: 'dim', iv: [0, 3, 6] },
    { id: 'dim7', label: 'dim7', iv: [0, 3, 6, 9] },
    { id: 'm7b5', label: 'm7♭5', iv: [0, 3, 6, 10] },
    { id: 'aug', label: 'aug', iv: [0, 4, 8] },
    { id: 'madd9', label: 'm(add9)', iv: [0, 2, 3, 7] },
    { id: 'maj9', label: 'maj9', iv: [0, 2, 4, 7, 11] },
    { id: 'm9', label: 'm9', iv: [0, 2, 3, 7, 10] },
    { id: 'mMaj7', label: 'm(maj7)', iv: [0, 3, 7, 11] },
  ];
  const QUALITY_BY_ID = Object.fromEntries(QUALITIES.map(q => [q.id, q]));

  const QUALITY_ALIASES = {
    '': '', 'maj': '', 'M': '', 'major': '', 'mayor': '',
    'm': 'm', 'min': 'm', '-': 'm', 'menor': 'm', 'mi': 'm',
    '7': '7', 'dom7': '7',
    'm7': 'm7', 'min7': 'm7', '-7': 'm7',
    'maj7': 'maj7', 'M7': 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', 'ma7': 'maj7', '7M': 'maj7',
    'sus2': 'sus2', '2': 'sus2', 'sus4': 'sus4', 'sus': 'sus4', '4': 'sus4',
    '5': '5', 'add9': 'add9', 'add2': 'add9', '6': '6', 'm6': 'm6', 'min6': 'm6', '9': '9',
    '7sus4': '7sus4', '7sus': '7sus4', 'dim': 'dim', '°': 'dim', 'o': 'dim',
    'dim7': 'dim7', '°7': 'dim7', 'o7': 'dim7', 'm7b5': 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5', 'm7♭5': 'm7b5',
    'aug': 'aug', '+': 'aug', 'madd9': 'madd9', 'm(add9)': 'madd9', 'maj9': 'maj9', 'M9': 'maj9',
    'm9': 'm9', 'min9': 'm9', 'mMaj7': 'mMaj7', 'm(maj7)': 'mMaj7', 'mM7': 'mMaj7',
  };

  // Well known open shapes, used as the first voicing when they exist.
  const OPEN = {
    guitar: {
      'C': ['x32010', '-32-1-'], 'C7': ['x32310', '-3241-'], 'Cmaj7': ['x32000', '-32---'], 'Cadd9': ['x32030', '-21-3-'],
      'Csus2': ['x30033', '-1--34'], 'Csus4': ['x33011', '-34-11'],
      'D': ['xx0232', '---132'], 'Dm': ['xx0231', '---231'], 'D7': ['xx0212', '---213'], 'Dm7': ['xx0211', '---211'],
      'Dmaj7': ['xx0222', '---123'], 'Dsus2': ['xx0230', '---13-'], 'Dsus4': ['xx0233', '---134'],
      'E': ['022100', '-231--'], 'Em': ['022000', '-23---'], 'E7': ['020100', '-2-1--'], 'Em7': ['020000', '-2----'],
      'Emaj7': ['021100', '-312--'], 'Esus4': ['022200', '-234--'], 'E5': ['022xxx', '-12---'],
      'F': ['133211', '134211'], 'Fmaj7': ['xx3210', '--321-'], 'Fm': ['133111', '134111'],
      'G': ['320003', '21---3'], 'G7': ['320001', '32---1'], 'Gmaj7': ['320002', '32---1'], 'G6': ['320000', '21----'],
      'A': ['x02220', '--123-'], 'Am': ['x02210', '--231-'], 'A7': ['x02020', '--2-3-'], 'Am7': ['x02010', '--2-1-'],
      'Amaj7': ['x02120', '--213-'], 'Asus2': ['x02200', '--12--'], 'Asus4': ['x02230', '--123-'], 'A5': ['x022xx', '--12--'],
      'B7': ['x21202', '-213-4'], 'Bm': ['x24432', '-13421'], 'B': ['x24442', '-13331'], 'Bb': ['x13331', '-13331'],
      'Cm': ['x35543', '-13421'], 'C#': ['x46664', '-13331'], 'C#m': ['x46654', '-13421'], 'Eb': ['x68886', '-13331'],
      'F#': ['244322', '134211'], 'F#m': ['244222', '134111'], 'Gm': ['355333', '134111'], 'Ab': ['466544', '134211'],
      'Abm': ['466444', '134111'], 'Gm7': ['353333', '131111'], 'Cm7': ['x35343', '-13121'], 'Bm7': ['x24232', '-13121'],
      'F#m7': ['242222', '131111'], 'Fm7': ['131111', '131111'], 'Bb7': ['x13131', '-13141'], 'C#m7': ['x46454', '-13121'],
      'F7': ['131211', '131211'], 'F#7': ['242322', '131211'], 'Bbmaj7': ['x13231', '-13241'], 'Bbm': ['x13321', '-13421'], 'Ebm': ['x68876', '-13421'],
    },
    ukulele: {
      'C': ['0003', '---3'], 'Cm': ['0333', '-111'], 'C7': ['0001', '---1'], 'Cmaj7': ['0002', '---2'],
      'D': ['2220', '123-'], 'Dm': ['2210', '231-'], 'D7': ['2223', '1112'],
      'E': ['4442', '2341'], 'Em': ['0432', '-321'], 'E7': ['1202', '12-3'],
      'F': ['2010', '2-1-'], 'Fm': ['1013', '1-24'],
      'G': ['0232', '-132'], 'Gm': ['0231', '-231'], 'G7': ['0212', '-213'],
      'A': ['2100', '21--'], 'Am': ['2000', '2---'], 'A7': ['0100', '-1--'], 'Am7': ['0000', '----'],
      'B': ['4322', '3211'], 'Bm': ['4222', '3111'], 'Bb': ['3211', '3211'],
    },
  };

  const pc = n => ((n % 12) + 12) % 12;
  const noteName = p => NOTES[pc(p)];

  function parseNote(s) {
    if (!s) return null;
    const m = s.match(/^([A-Ga-g])([#b♯♭]?)/);
    if (!m) return null;
    const letter = m[1].toUpperCase();
    const acc = m[2].replace('♯', '#').replace('♭', 'b');
    const key = letter + acc;
    let p = NOTES.indexOf(key);
    if (p === -1) p = ALIASES[key];
    if (p === undefined || p === -1) p = NOTES.indexOf(letter);
    return { pc: p, len: m[0].length };
  }

  /** Parse "F#m7", "Bb maj7", "C/E" into {root, quality, bass}. */
  function parseChordName(str) {
    const s = (str || '').trim().replace(/\s+/g, '');
    const root = parseNote(s);
    if (!root) return null;
    let rest = s.slice(root.len);
    let bass = null;
    const slash = rest.indexOf('/');
    if (slash !== -1) {
      const b = parseNote(rest.slice(slash + 1));
      if (b) bass = b.pc;
      rest = rest.slice(0, slash);
    }
    const q = QUALITY_ALIASES[rest] ?? QUALITY_ALIASES[rest.toLowerCase()];
    if (q === undefined) return null;
    return { root: root.pc, quality: q, bass };
  }

  function chordName(root, quality, bass) {
    let n = noteName(root) + quality;
    if (bass != null && pc(bass) !== pc(root)) n += '/' + noteName(bass);
    return n;
  }

  /** Name the chord a set of frets produces. Returns null if nothing sensible. */
  function detect(frets, instrument) {
    const inst = INSTRUMENTS[instrument];
    const sounding = frets.map((f, i) => (f >= 0 ? inst.midi[i] + f : null)).filter(n => n != null);
    if (sounding.length < 2) return null;
    const pcs = [...new Set(sounding.map(pc))];
    const bass = pc(Math.min(...sounding));
    let best = null;
    for (const r of pcs) {
      const set = new Set(pcs.map(p => pc(p - r)));
      QUALITIES.forEach((q, qi) => {
        const ivs = new Set(q.iv);
        const extra = [...set].filter(i => !ivs.has(i)).length;
        if (extra) return;
        const missing = q.iv.filter(i => !set.has(i));
        // Only the fifth may be omitted, and only from chords with 4+ notes.
        if (missing.length > 1 || (missing.length === 1 && (missing[0] !== 7 || q.iv.length < 4))) return;
        let score = qi * 0.1 + missing.length * 3;
        if (r !== bass) score += 2;
        if (!best || score < best.score) best = { root: r, quality: q.id, score };
      });
    }
    if (!best) return null;
    return chordName(best.root, best.quality, best.root !== bass ? bass : null);
  }

  /*
   * Fingering: every way four fingers can hold the notes is tried and the most comfortable one
   * wins. Fixed rules: a finger never sits on a lower fret than a lower-numbered finger, a finger
   * holds several strings only as a barre on one fret, nothing under a barre is open, muted or
   * lower, and fingers stretch at most one fret beyond one per fret. The cost then prefers fewer
   * fingers, no pinky, the lower finger on the thicker string at a shared fret, no stretches, and
   * barres only where they are the usual choice (the index across to the top strings, the ring
   * across three strings in an A shape).
   */
  function fingering(frets) {
    const notes = frets.map((f, s) => ({ s, f })).filter(x => x.f > 0).sort((a, b) => a.f - b.f || a.s - b.s);
    if (!notes.length) return { fingers: frets.map(() => ''), cost: 0 };
    const lo = notes[0].f, hi = notes[notes.length - 1].f;
    if (hi - lo > 3) return null;
    // With open strings ringing the hand sits in first position, one finger per fret.
    const openPos = frets.includes(0) && hi <= 4;
    const pick = new Array(notes.length);
    let best = null;

    // Notes go from the lowest fret up; each new fret may only use fingers above those already down.
    (function walk(i, floor, top) {
      if (i === notes.length) {
        const c = cost();
        if (c != null && (!best || c < best.cost)) best = { cost: c, pick: pick.slice() };
        return;
      }
      const fl = i > 0 && notes[i].f !== notes[i - 1].f ? top + 1 : floor;
      for (let k = fl; k <= 4; k++) {
        pick[i] = k;
        walk(i + 1, fl, Math.max(top, k));
      }
    })(0, 1, 0);

    function cost() {
      const by = {};
      notes.forEach((x, i) => (by[pick[i]] ||= []).push(x));
      const used = Object.keys(by).map(Number).sort((a, b) => a - b);
      const fretOf = k => by[k][0].f;
      let c = used.length + (by[4] ? 0.6 : 0);
      c += openPos ? Math.abs(used[0] - lo) * 0.5 : (used[0] - 1) * 1.5;
      for (let a = 0; a < used.length; a++) {
        for (let b = a + 1; b < used.length; b++) {
          const i = used[a], j = used[b];
          const gap = fretOf(j) - fretOf(i);
          if (gap > j - i + 1) return null; // a stretch no hand makes
          // Sharing a fret, the lower finger usually takes the thicker string.
          if (!gap && Math.max(...by[i].map(x => x.s)) > Math.min(...by[j].map(x => x.s))) c += 1.5;
        }
        if (a + 1 < used.length) {
          const i = used[a], j = used[a + 1];
          const gap = fretOf(j) - fretOf(i), d = j - i;
          if (gap > d) c += (gap - d) * (i >= 2 ? 2.5 : 1.5); // stretching, hardest past the middle finger
          if (d - 1 > gap) c += (d - 1 - gap) * 0.6;           // a finger skipped for no reason
        }
      }
      for (const k of used) {
        const held = by[k];
        if (held.length < 2) continue;
        const f = held[0].f;
        const from = held[0].s, to = held[held.length - 1].s;
        const span = to - from + 1;
        // The index barres anything; the ring up to four strings; middle and pinky only two.
        if (span > (k === 1 ? 6 : k === 3 ? 4 : 2)) return null;
        let holes = 0;
        for (let s = from; s <= to; s++) {
          if (frets[s] < f) return null;
          if (frets[s] === f && !held.some(x => x.s === s)) return null;
          if (frets[s] > f) {
            if (k !== 1) return null; // only the index barres under other fingers
            holes++;
          }
        }
        // Past the barre the flat finger lies over the thinner strings: nothing else fits on that
        // fret there, and open strings get muted.
        for (let s = to + 1; s < frets.length; s++) if (frets[s] === f) return null;
        const openAfter = frets.slice(to + 1).includes(0);
        c += k === 1 ? 0.6 + (holes ? 1.2 : 0) : 2 + (span - 2) * 0.4 + (k !== 3 ? 0.8 : 0);
        if (openAfter) c += span === 2 ? 1.2 : 4;
        // Reaching past the tip of a long index barre to a thicker string.
        if (k === 1 && span >= 3 && frets.slice(0, from).some(x => x > 0)) c += 2;
        // A barre that also has to stretch from the finger behind it.
        const prev = used[used.indexOf(k) - 1];
        if (k !== 1 && prev && f - fretOf(prev) > k - prev) c += 2;
      }
      return c;
    }

    if (!best) return null;
    const fingers = frets.map(() => '');
    notes.forEach((x, i) => { fingers[x.s] = String(best.pick[i]); });
    return { fingers, cost: best.cost };
  }

  /** Fingers 1-4 for a set of frets, or null when one hand can't hold them. */
  function autoFinger(frets) {
    const r = fingering(frets);
    return r ? r.fingers : null;
  }

  // Shapes harder than this to hold are left out of the search.
  const MAX_COST = 7.2;

  /** Search playable voicings for a chord, one per neck position. */
  function findVoicings(root, quality, instrument, limit = 8) {
    const inst = INSTRUMENTS[instrument];
    const q = QUALITY_BY_ID[quality];
    if (!q) return [];
    const n = inst.midi.length;
    const tones = new Set(q.iv.map(i => pc(root + i)));
    const fifth = pc(root + 7);
    const required = [...tones].filter(t => !(t === fifth && q.iv.length >= 4));
    const found = new Map();
    // Guitar power chords are root, fifth and octave on the bass strings.
    const power = q.iv.length === 2 && n === 6;
    const minPlayed = power ? 3 : Math.min(inst.minPlayed, n);

    for (let w = 1; w <= 12; w++) {
      const options = inst.midi.map(m => {
        const o = [-1];
        if (tones.has(pc(m))) o.push(0);
        for (let f = w; f < w + inst.span; f++) if (tones.has(pc(m + f))) o.push(f);
        return o;
      });
      const cur = new Array(n);
      (function walk(s) {
        if (s === n) return consider(cur.slice());
        for (const f of options[s]) { cur[s] = f; walk(s + 1); }
      })(0);
    }

    function consider(frets) {
      const played = frets.map((f, i) => (f >= 0 ? i : -1)).filter(i => i >= 0);
      if (played.length < minPlayed || (power && played[0] > 2)) return;
      if (played[played.length - 1] - played[0] + 1 !== played.length) return; // no muted string in the middle
      const notes = played.map(i => inst.midi[i] + frets[i]);
      const have = new Set(notes.map(pc));
      if (!required.every(t => have.has(t))) return;
      if (inst.bassRoot && pc(Math.min(...notes)) !== root) return;
      const fretted = frets.filter(f => f > 0);
      const spread = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      if (spread >= inst.span) return;
      // A wide stretch is fine for a few fingers, not on top of a barre.
      if (spread >= 3 && fretted.length > 4) return;
      const key = frets.join(',');
      if (found.has(key)) return;
      const minF = fretted.length ? Math.min(...fretted) : 0;
      const opens = frets.filter(f => f === 0).length;
      // Mixing open strings with high positions is rarely playable.
      if (opens && Math.max(0, ...fretted) > 4) return;
      const hand = fingering(frets);
      if (!hand || hand.cost > MAX_COST) return;
      const fingers = hand.fingers;
      const barre = fingers.filter(x => x === '1').length > 1;
      const score = minF * 0.6 - played.length * 1.2 + (have.has(fifth) ? 0 : 1.5) + (barre ? 0.4 : 0) - opens * 0.3 + hand.cost * 0.6;
      found.set(key, { frets, fingers, minF, score });
    }

    const best = new Map();
    for (const v of found.values()) {
      const bucket = v.minF <= 1 ? 0 : v.minF;
      if (!best.has(bucket) || v.score < best.get(bucket).score) best.set(bucket, v);
    }
    const name = chordName(root, quality);
    let list = [...best.values()].sort((a, b) => a.minF - b.minF);
    const open = OPEN[instrument][name];
    if (open) {
      const frets = parseFrets(open[0], n);
      list = list.filter(v => v.frets.join(',') !== frets.join(','));
      list.unshift({ frets, fingers: parseFingers(open[1], n) });
    }
    return list.slice(0, limit).map(v => ({ name, frets: v.frets, fingers: v.fingers }));
  }

  /* Compact codes: "x32010" or "x-10-12-12-11-x" for frets; "-32-1-" or "T+1+3" for fingers. */
  function parseFrets(code, n) {
    const parts = code.includes('-') ? code.split('-') : code.split('');
    const out = [];
    for (let i = 0; i < n; i++) {
      const p = (parts[i] || 'x').toLowerCase();
      out.push(p === 'x' || p === '' || isNaN(+p) ? -1 : Math.min(24, Math.max(0, parseInt(p, 10))));
    }
    return out;
  }
  function fretsCode(frets) {
    const parts = frets.map(f => (f < 0 ? 'x' : String(f)));
    return parts.some(p => p.length > 1) ? parts.join('-') : parts.join('');
  }
  function parseFingers(code, n) {
    const parts = code.includes('+') ? code.split('+') : code.split('');
    const out = [];
    for (let i = 0; i < n; i++) {
      const p = (parts[i] || '').toUpperCase();
      out.push(/^[1-4T]$/.test(p) ? p : '');
    }
    return out;
  }
  function fingersCode(fingers) {
    return fingers.map(f => f || '-').join('');
  }

  /** Scale degree of a note relative to the root: 1, ♭3, 5, ♭7… Seconds read as 9 when the chord has a seventh. */
  const DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♯5', '6', '♭7', '7'];
  function degree(notePc, rootPc, extended) {
    const i = pc(notePc - rootPc);
    if (extended && i === 2) return '9';
    if (extended && i === 1) return '♭9';
    return DEGREES[i];
  }

  /** Whether a set of sounding pitch classes includes a seventh above the root. */
  function hasSeventh(pcs, rootPc) {
    return pcs.some(p => [10, 11].includes(pc(p - rootPc)));
  }

  /* Chords that belong to a key, in scale order. */
  const SCALES = {
    major: {
      steps: [0, 2, 4, 5, 7, 9, 11],
      triads: ['', 'm', 'm', '', '', 'm', 'dim'],
      sevenths: ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'],
      romans: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
    },
    minor: {
      steps: [0, 2, 3, 5, 7, 8, 10],
      triads: ['m', 'dim', '', 'm', 'm', '', ''],
      sevenths: ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'],
      romans: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
    },
  };

  /** Diatonic chords of a key. Minor keys also offer the major V borrowed from harmonic minor. */
  function keyChords(tonic, mode, sevenths) {
    const sc = SCALES[mode];
    const list = sc.steps.map((st, i) => {
      const quality = sevenths ? sc.sevenths[i] : sc.triads[i];
      return { root: pc(tonic + st), quality, roman: sc.romans[i], name: chordName(tonic + st, quality) };
    });
    if (mode === 'minor') {
      const quality = sevenths ? '7' : '';
      list.push({ root: pc(tonic + 7), quality, roman: 'V', name: chordName(tonic + 7, quality), borrowed: true });
    }
    return list;
  }

  /** Roman numeral of a chord name within a key, or null when it is outside the key. */
  function romanIn(name, tonic, mode) {
    const c = parseChordName(name);
    if (!c) return null;
    const hit = [...keyChords(tonic, mode, false), ...keyChords(tonic, mode, true)].find(k => k.root === c.root && k.quality === c.quality);
    return hit ? hit.roman : null;
  }

  window.Theory = {
    keyChords, romanIn,
    degree, hasSeventh,
    NOTES, INSTRUMENTS, QUALITIES, QUALITY_BY_ID, pc, noteName, parseNote, parseChordName, chordName,
    detect, fingering, autoFinger, findVoicings, parseFrets, fretsCode, parseFingers, fingersCode,
  };
})();
