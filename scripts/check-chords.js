/*
 * Checks every chord the app can show: run with `node scripts/check-chords.js`.
 *
 * 1. Standard fingerings: shapes whose usual fingering is well known must come out of the
 *    automatic fingering as players write them.
 * 2. Every position of every chord (12 roots, every type, guitar and ukulele): only chord
 *    tones with the root present, a finger on every fretted string and none on open or muted
 *    ones, no finger on a lower fret than a lower-numbered finger, and barres only over strings
 *    fretted at or above them.
 */
const fs = require('fs');
const path = require('path');

global.window = {};
eval(fs.readFileSync(path.join(__dirname, '../js/theory.js'), 'utf8'));
const T = window.Theory;

// [name, frets, accepted fingerings separated by |]; "uke:" marks ukulele shapes.
const STANDARD = [
  ['C', 'x32010', '-32-1-'], ['C7', 'x32310', '-3241-'], ['Cadd9', 'x32030', '-21-3-'], ['Csus4', 'x33011', '-34-11'],
  ['D', 'xx0232', '---132'], ['Dm', 'xx0231', '---231'], ['D7', 'xx0212', '---213'], ['Dm7', 'xx0211', '---211'],
  ['E', '022100', '-231--'], ['E7', '020100', '-2-1--'], ['F', '133211', '134211'], ['Fm', '133111', '134111'],
  ['Fmaj7', 'xx3210', '--321-'], ['G', '320003', '21---3'], ['G7', '320001', '32---1'], ['A', 'x02220', '--123-'],
  ['Am', 'x02210', '--231-'], ['A7', 'x02020', '--1-2-|--2-3-'], ['Am7', 'x02010', '--2-1-'], ['Amaj7', 'x02120', '--213-'],
  ['B7', 'x21202', '-213-4'], ['Bm', 'x24432', '-13421'], ['B', 'x24442', '-13331'], ['Cm', 'x35543', '-13421'],
  ['F#m', '244222', '134111'], ['Gm7', '353333', '131111'], ['Cm7', 'x35343', '-13121'], ['F7', '131211', '131211'],
  ['Bb7', 'x13131', '-13141'], ['Bbmaj7', 'x13231', '-13241'], ['Bbsus2', 'x13311', '-13411'], ['Fmaj7', '132211', '142311'],
  ['CmMaj7', 'x35443', '-14231'], ['D', 'x54232', '-43121'], ['E', 'xx2454', '--1243'], ['Bm7b5', 'x2323x', '-1324-'],
  ['Cdim7', 'x3424x', '-2314-|-1324-'], ['C9', 'x3233x', '-2134-'], ['A7', '575685', '131241'], ['F#m7b5', '2x221x', '2-341-'],
  ['Cmaj7', 'x3545x', '-1324-'], ['Gm', 'x-10-12-12-11-10', '-13421'], ['C5', 'x355xx', '-134--'], ['Emaj9', '021102', '-312-4'],
  ['uke:C', '0003', '---3'], ['uke:D', '2220', '123-'], ['uke:Dm', '2210', '231-'], ['uke:D7', '2223', '1112'],
  ['uke:Em', '0432', '-321'], ['uke:E7', '1202', '12-3'], ['uke:F', '2010', '2-1-'], ['uke:Fm', '1013', '1-24'],
  ['uke:G', '0232', '-132'], ['uke:G7', '0212', '-213'], ['uke:A', '2100', '21--'], ['uke:Bm', '4222', '3111'],
  ['uke:Bb', '3211', '3211'], ['uke:Cm7', '3333', '1111'], ['uke:C#7', '1112', '1112'], ['uke:C7sus4', '3533', '1311'],
  ['uke:Bb7', '1211', '1211'], ['uke:Dm7', '2213', '2314'], ['uke:C#m', '1104', '11-4'], ['uke:Gmaj7', '0222', '-111'],
  ['uke:Gm7', '0211', '-211'], ['uke:C#', '1114', '1114'], ['uke:F7', '2313', '2314'],
];

let failures = 0;
const fail = msg => { failures++; console.log('  ✗ ' + msg); };

console.log('Digitaciones de referencia');
for (const [label, code, want] of STANDARD) {
  const n = label.startsWith('uke:') ? 4 : 6;
  const got = T.fingersCode(T.autoFinger(T.parseFrets(code, n)) || []);
  if (!want.split('|').includes(got)) fail(`${label} ${code}: esperaba ${want}, salió ${got}`);
}

/** What is wrong with a position, as a list of messages. */
function problems(frets, fingers) {
  const out = [];
  frets.forEach((f, s) => {
    if (f > 0 && !/^[1-4T]$/.test(fingers[s])) out.push(`cuerda ${s + 1} pisada sin dedo`);
    if (f <= 0 && fingers[s]) out.push(`dedo en la cuerda ${s + 1}, que no se pisa`);
  });
  const by = {};
  frets.forEach((f, s) => { if (f > 0 && /^[1-4]$/.test(fingers[s])) (by[fingers[s]] ||= []).push({ s, f }); });
  for (const k in by) {
    if (new Set(by[k].map(x => x.f)).size > 1) out.push(`dedo ${k} en dos trastes`);
    const lo = Math.min(...by[k].map(x => x.s)), hi = Math.max(...by[k].map(x => x.s));
    for (let s = lo; s <= hi; s++) if (frets[s] < by[k][0].f) out.push(`cejilla del dedo ${k} sobre la cuerda ${s + 1}`);
  }
  for (const a in by) for (const b in by) if (+a < +b && by[a][0].f > by[b][0].f) out.push(`dedo ${a} más arriba que el ${b}`);
  return out;
}

console.log('Todas las posiciones');
let total = 0;
for (const inst of ['guitar', 'ukulele']) {
  const midi = T.INSTRUMENTS[inst].midi;
  for (let root = 0; root < 12; root++) {
    for (const q of T.QUALITIES) {
      const list = T.findVoicings(root, q.id, inst);
      if (!list.length) fail(`${inst} ${T.chordName(root, q.id)}: sin posiciones`);
      for (const v of list) {
        total++;
        const tones = new Set(q.iv.map(i => T.pc(root + i)));
        const pcs = v.frets.map((f, s) => (f >= 0 ? T.pc(midi[s] + f) : null)).filter(p => p != null);
        const p = problems(v.frets, v.fingers);
        if (pcs.some(x => !tones.has(x))) p.push('nota fuera del acorde');
        if (!pcs.includes(root)) p.push('sin tónica');
        if (p.length) fail(`${inst} ${v.name} ${T.fretsCode(v.frets)} ${T.fingersCode(v.fingers)}: ${p.join('; ')}`);
      }
    }
  }
}

console.log(failures ? `\n${failures} problemas` : `\nTodo bien: ${STANDARD.length} digitaciones de referencia y ${total} posiciones revisadas.`);
process.exit(failures ? 1 : 0);
