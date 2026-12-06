// Εικονογράμματα ασκήσεων (SVG, χωρίς εξωτερικά αρχεία).
// Φιγούρα με χοντρές γραμμές πάνω στον εξοπλισμό της άσκησης· τα κομμάτια του σώματος που δουλεύουν χρωματίζονται
// (κόκκινο = κύριοι μύες, κεχριμπαρί = βοηθητικοί). Κάθε σκηνή = λίστα «στάσεων» (keyframes) που εναλλάσσονται ομαλά.
// Απλό 3D: x = μπρος/πίσω, y = πάνω/κάτω, z = πλάι (πλάτος σώματος). Η μεγάλη προβολή γυρίζει γύρω από τον κάθετο άξονα (x=80).
// Σημεία: head, neck, hip (στη μέση, z=0), el/ha (αγκώνας/χέρι), kn/ft (γόνατο/πόδι) ως [x, y, z]. Το z είναι το πλάτος της κοντινής
// πλευράς· η άλλη πλευρά είναι κατοπτρική. Αν δοθούν el2/ha2/kn2/ft2 (π.χ. τρέξιμο), είναι η άλλη πλευρά με δικές της θέσεις.
// Χώρος σχεδίασης 160×120, δάπεδο στο y=112. API: Stickman.svg(code, big), setMap, muscles, motions, labels, codes, svgMotion.
(function () {
  const SH = 10, HP = 7;   // μισό πλάτος ώμων / λεκάνης
  const ST = { head:[82,18], neck:[80,31], hip:[79,64], el:[81,48], ha:[82,64], kn:[79,88], ft:[79,110] };
  const P = (o, b) => Object.assign(JSON.parse(JSON.stringify(b || ST)), o || {});
  const lerp = (a, b, k) => a.map((v, i) => v + ((b[i] ?? v) - v) * k);

  // ---------- Προβολή ----------
  let C = 1, S = 0;
  const pj = (x, y, z = 0) => [80 + (x - 80) * C + z * S, y];
  const f1 = n => (+n).toFixed(1);
  // Κουτί (άξονες x, y, z) → πάντα ορθογώνιο στην οθόνη
  function box(x1, x2, y1, y2, z1, z2, c = 'eq', r = 3) {
    const xs = [pj(x1, 0, z1)[0], pj(x1, 0, z2)[0], pj(x2, 0, z1)[0], pj(x2, 0, z2)[0]];
    const a = Math.min(...xs), b = Math.max(...xs);
    return `<rect class="${c}" x="${f1(a)}" y="${f1(y1)}" width="${f1(Math.max(b - a, 1))}" height="${f1(y2 - y1)}" rx="${Math.min(r, (b - a) / 2, (y2 - y1) / 2).toFixed(1)}"/>`;
  }
  // Κεκλιμένη πλάκα (από p1 σε p2, πλάτος z1..z2): πολύγωνο με χοντρό περίγραμμα
  function slab(p1, p2, z1, z2, c = 'pad') {
    const pts = [pj(p1[0], p1[1], z1), pj(p1[0], p1[1], z2), pj(p2[0], p2[1], z2), pj(p2[0], p2[1], z1)];
    return `<polygon class="${c}" points="${pts.map(p => p.map(f1).join(',')).join(' ')}"/>`;
  }
  const seg = (a, b, c = 'eqs') => { const p = pj(...a), q = pj(...b); return `<line class="${c}" x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}"/>`; };
  const col = (x, y1, y2, z = 0, w = 5, c = 'eq2') => box(x - w / 2, x + w / 2, y1, y2, z - w / 2, z + w / 2, c, 2);
  const disc = (x, y, z, r, c = 'eq2') => { const p = pj(x, y, z); return `<ellipse class="${c}" cx="${f1(p[0])}" cy="${f1(y)}" rx="${f1(Math.max(r * Math.abs(C), 1.6))}" ry="${r}"/>`; };
  // Μπάρα κατά μήκος του z με δίσκους στα άκρα
  const barbell = (p, half = 30, r = 11) => { const ends = [-half + 4, half - 4].sort((a, b) => a * C - b * C);
    return seg([p[0], p[1], -half], [p[0], p[1], half], 'eqs') + ends.map(z => disc(p[0], p[1], z, r) + disc(p[0], p[1], z, r * .38, 'eq')).join(''); };
  const dumbbell = (p, z) => seg([p[0], p[1], z - 6], [p[0], p[1], z + 6], 'eqs') + disc(p[0], p[1], z - 5, 5.5) + disc(p[0], p[1], z + 5, 5.5);
  const dbs = (k) => dumbbell(k.ha, k.ha[2]) + dumbbell(k.ha2, k.ha2[2]);   // αλτήρας σε κάθε χέρι
  const kb = p => { const q = pj(p[0], p[1], p[2] || 0); return `<circle class="eq2" cx="${f1(q[0])}" cy="${f1(q[1] + 8)}" r="7"/><path class="eqs thin" d="M${f1(q[0] - 4)} ${f1(q[1] + 3)} Q${f1(q[0])} ${f1(q[1] - 4)} ${f1(q[0] + 4)} ${f1(q[1] + 3)}"/>`; };
  const handC = k => [(k.ha[0] + k.ha2[0]) / 2, (k.ha[1] + k.ha2[1]) / 2, (k.ha[2] + k.ha2[2]) / 2];   // ανάμεσα στα χέρια
  const cable = (from, to) => seg(from, to, 'cable') + (p => `<circle class="eq" cx="${f1(p[0])}" cy="${f1(p[1])}" r="4"/>`)(pj(...from));
  const roll = (x, y, half) => seg([x, y, -half], [x, y, half], 'roll');
  const bench = (x1, x2, y, half = 11) => box(x1, x2, y, y + 7, -half, half, 'eq', 3.5) + col(x1 + 8, y + 7, 112, 0, 5) + col(x2 - 8, y + 7, 112, 0, 5);
  const seat = (x, y = 86, back = true) => box(x - 14, x + 16, y, y + 7, -12, 12, 'eq', 3.5) + col(x + 1, y + 7, 112, 0, 6) + (back ? box(x - 18, x - 11, y - 38, y + 4, -12, 12, 'eq', 3.5) : '');
  const handles = (k, h = 16) => [k.ha, k.ha2].map(p => box(p[0] - 2.5, p[0] + 2.5, p[1] - h / 2, p[1] + h / 2, p[2] - 2.5, p[2] + 2.5, 'eq2', 2.5)).join('');

  // ---------- Σκηνές ανά άσκηση βιβλιοθήκης ----------
  // f: στάσεις · ms: διάρκεια · back(k)/front(k): εξοπλισμός πίσω/μπροστά από τη φιγούρα · ang: προεπιλεγμένη γωνία θέασης
  const SQ_TOP = P({ head:[84,18], el:[66,44,17], ha:[72,30,19], kn:[79,88,11], ft:[79,110,11] });
  const SQ_BOT = { head:[98,44], neck:[87,54], hip:[60,82], el:[74,68,17], ha:[80,54,19], kn:[86,90,13], ft:[79,110,11] };
  const HINGE = { head:[112,42], neck:[101,48], hip:[72,64], el:[102,64,12], ha:[103,80,13], kn:[82,87,8], ft:[79,110,8] };
  const RUN1 = { head:[86,18], neck:[82,31], hip:[78,63], el:[70,46,11], ha:[80,56,10], el2:[92,44,11], ha2:[100,34,10], kn:[94,80,6], ft:[88,100,6], kn2:[70,86,6], ft2:[58,104,6] };
  const RUN2 = { head:[86,18], neck:[82,31], hip:[78,63], el:[92,44,11], ha:[100,34,10], el2:[70,46,11], ha2:[80,56,10], kn:[70,86,6], ft:[58,104,6], kn2:[94,80,6], ft2:[88,100,6] };
  const PU_UP = { head:[114,60], neck:[102,66], hip:[62,80], el:[102,88,14], ha:[102,110,15], kn:[42,94,6], ft:[22,110,6] };
  const PU_DN = { head:[114,84], neck:[102,90], hip:[62,96], el:[88,96,20], ha:[102,110,15], kn:[42,102,6], ft:[22,110,6] };
  const LY = { head:[30,98], neck:[42,102], hip:[74,104], el:[54,96,9], ha:[46,92,4], kn:[92,84,8], ft:[106,108,8] };
  const GUARD = { head:[84,20], neck:[80,32], hip:[76,64], el:[90,48,10], ha:[96,36,5], el2:[86,46,10], ha2:[92,30,5], kn:[90,88,9], ft:[96,110,9], kn2:[68,88,9], ft2:[62,110,9] };
  const SCN = {
    squat_barbell: { ms:2000, f:[SQ_TOP, SQ_BOT], back:k => barbell([k.neck[0] - 6, k.neck[1] - 1], 32, 12) },
    goblet_squat: { ms:2000, f:[P({ el:[90,46,9], ha:[92,36,3], kn:[79,88,11], ft:[79,110,11] }), { ...SQ_BOT, el:[100,64,9], ha:[100,52,3] }], front:k => kb([k.ha[0] + 2, k.ha[1] - 2, 0]) },
    leg_press: { ms:1900, back:k => slab([28, 60], [58, 100], -13, 13) + box(40, 74, 100, 107, -12, 12) + col(57, 107, 112, 0, 6) + slab([104, 50], [136, 108], -5, 5, 'pad thin')
        + slab([k.ft[0] + 1, k.ft[1] - 14], [k.ft[0] + 9, k.ft[1] + 9], -17, 17),
      f:[{ head:[30,58], neck:[40,68], hip:[62,92], el:[56,82,13], ha:[66,96,15], kn:[76,72,9], ft:[98,78,9] }, { head:[30,58], neck:[40,68], hip:[62,92], el:[56,82,13], ha:[66,96,15], kn:[84,78,9], ft:[104,64,9] }] },
    leg_extension: { ms:1700, back:() => seat(70), front:k => roll(k.ft[0] + 2, k.ft[1] + 6, 13),
      f:[{ head:[68,40], neck:[66,53], hip:[68,86], el:[72,70,13], ha:[80,88,15], kn:[92,86,7], ft:[94,108,7] }, { head:[68,40], neck:[66,53], hip:[68,86], el:[72,70,13], ha:[80,88,15], kn:[92,86,7], ft:[114,80,7] }] },
    leg_curl: { ms:1700, back:() => seat(70) + roll(93, 78, 13), front:k => roll(k.ft[0] + 2, k.ft[1] + 7, 13),
      f:[{ head:[68,40], neck:[66,53], hip:[68,86], el:[72,70,13], ha:[80,88,15], kn:[92,86,7], ft:[114,80,7] }, { head:[68,40], neck:[66,53], hip:[68,86], el:[72,70,13], ha:[80,88,15], kn:[92,86,7], ft:[90,108,7] }] },
    lunge_dumbbell: { ms:2000, front:k => dbs(k),
      f:[P({ el:[80,48,12], ha:[81,66,13], kn:[84,88,6], ft:[86,110,6], kn2:[78,88,6], ft2:[76,110,6] }),
         { head:[82,32], neck:[80,45], hip:[78,78], el:[79,62,12], ha:[80,80,13], kn:[100,80,6], ft:[102,110,6], kn2:[62,102,6], ft2:[44,108,6] }] },
    romanian_deadlift: { ms:2100, front:k => barbell(handC(k)), f:[P({ el:[82,48,12], ha:[84,64,13], kn:[79,88,8], ft:[79,110,8] }), HINGE] },
    deadlift: { ms:2200, front:k => barbell(handC(k), 30, 12),
      f:[{ head:[110,46], neck:[99,52], hip:[70,76], el:[98,72,12], ha:[98,99,13], kn:[92,88,9], ft:[80,110,8] }, P({ el:[82,48,12], ha:[84,66,13], kn:[79,88,8], ft:[79,110,8] })] },
    hip_thrust: { ms:1800, back:() => box(4, 40, 70, 77, -26, 26, 'eq', 3.5) + col(12, 77, 112, -18, 5) + col(12, 77, 112, 18, 5), front:k => barbell([k.hip[0] + 2, k.hip[1] - 10]),
      f:[{ head:[22,62], neck:[34,74], hip:[60,100], el:[46,88,17], ha:[58,92,17], kn:[82,84,10], ft:[90,110,10] }, { head:[22,62], neck:[34,74], hip:[62,76], el:[48,82,17], ha:[60,72,17], kn:[86,78,10], ft:[90,110,10] }] },
    calf_raise: { ms:1400, back:k => box(62, 98, 104, 112, -18, 18, 'eq', 2) + col(66, 6, 112, 0, 6) + roll(k.neck[0] - 4, k.neck[1] - 4, 18),
      f:[P({ el:[84,44,16], ha:[86,30,16], ft:[80,103,7] }, { ...ST, head:[82,11], neck:[80,24], hip:[79,57], kn:[79,81,7] }),
         P({ el:[84,38,16], ha:[86,24,16], ft:[80,103,7] }, { ...ST, head:[82,4], neck:[80,17], hip:[79,50], kn:[79,75,7] })] },
    box_jump: { ms:2200, back:() => box(98, 132, 84, 112, -18, 18, 'eq', 3),
      f:[{ ...SQ_BOT, head:[90,44], neck:[84,54], hip:[64,80], el:[66,64,11], ha:[58,72,11], kn:[86,90,9], ft:[79,110,9] },
         { head:[96,4], neck:[94,17], hip:[92,48], el:[104,28,11], ha:[112,16,11], kn:[106,62,9], ft:[106,80,9] },
         { head:[118,38], neck:[112,49], hip:[98,72], el:[120,56,11], ha:[126,46,11], kn:[118,72,9], ft:[114,84,9] }] },
    lat_pulldown: { ms:1800, back:k => col(127, 2, 112, 0, 6) + box(70, 130, 2, 8, -3, 3, 'eq2', 3) + seat(70, 88, false) + roll(96, 72, 14) + cable([76, 7, 0], handC(k)),
      front:k => seg([handC(k)[0], handC(k)[1], -26], [handC(k)[0], handC(k)[1], 26], 'eqs bar'),
      f:[{ head:[72,40], neck:[72,52], hip:[70,84], el:[80,28,22], ha:[76,12,21], kn:[94,82,9], ft:[96,110,9] },
         { head:[70,40], neck:[71,52], hip:[70,84], el:[58,64,19], ha:[72,48,21], kn:[94,82,9], ft:[96,110,9] }] },
    seated_row: { ms:1800, back:k => box(36, 88, 98, 105, -10, 10, 'eq', 3.5) + box(110, 118, 86, 112, -13, 13, 'eq', 2) + col(136, 2, 112, 0, 6) + cable([136, 74, 0], handC(k)),
      front:k => seg([handC(k)[0], handC(k)[1], -6], [handC(k)[0], handC(k)[1], 6], 'eqs bar'),
      f:[{ head:[72,56], neck:[66,66], hip:[52,96], el:[86,74,9], ha:[104,76,4], kn:[80,82,9], ft:[108,96,9] }, { head:[58,52], neck:[58,64], hip:[52,96], el:[42,74,12], ha:[66,76,4], kn:[80,82,9], ft:[108,96,9] }] },
    db_row: { ms:1700, back:() => bench(64, 116, 84, 12), front:k => dumbbell(k.ha, k.ha[2]),
      f:[{ head:[106,50], neck:[94,58], hip:[56,62], el:[94,74,11], ha:[94,92,11], el2:[96,70,9], ha2:[98,82,9], kn:[52,86,9], ft:[46,110,10] },
         { head:[106,50], neck:[94,58], hip:[56,62], el:[80,52,13], ha:[90,70,11], el2:[96,70,9], ha2:[98,82,9], kn:[52,86,9], ft:[46,110,10] }] },
    face_pull: { ms:1700, back:k => col(134, 2, 112, 0, 6) + cable([134, 26, 0], handC(k)), front:k => seg([k.ha[0], k.ha[1], k.ha[2]], [k.ha2[0], k.ha2[1], k.ha2[2]], 'cable'),
      f:[P({ el:[100,34,13], ha:[118,28,5], kn:[84,88,9], ft:[86,110,10], kn2:[76,88,9], ft2:[74,110,10] }), P({ el:[66,26,24], ha:[92,22,16], kn:[84,88,9], ft:[86,110,10], kn2:[76,88,9], ft2:[74,110,10] })] },
    rowing_machine: { ms:2000, back:k => box(20, 130, 104, 110, -5, 5, 'eq', 3) + box(118, 138, 84, 106, -10, 10, 'eq2', 7) + box(k.hip[0] - 9, k.hip[0] + 11, 98, 104, -9, 9, 'eq', 3) + cable([124, 92, 0], handC(k)),
      front:k => seg([handC(k)[0], handC(k)[1], -16], [handC(k)[0], handC(k)[1], 16], 'eqs bar'),
      f:[{ head:[84,60], neck:[76,70], hip:[62,96], el:[90,80,14], ha:[104,84,13], kn:[80,74,8], ft:[100,98,8] }, { head:[30,56], neck:[38,66], hip:[40,96], el:[42,86,16], ha:[58,82,13], kn:[68,90,8], ft:[100,98,8] }] },
    pull_up: { ms:1800, ang:30, back:() => seg([80, 9, -34], [80, 9, 34], 'eqs bar') + col(80, 9, 112, -32, 5) + col(80, 9, 112, 32, 5),
      f:[{ head:[87,29], neck:[80,36], hip:[80,68], el:[80,22,23], ha:[80,9,22], kn:[76,90,5], ft:[84,104,5] },
         { head:[87,6], neck:[80,18], hip:[80,50], el:[72,22,26], ha:[80,9,22], kn:[76,72,5], ft:[84,86,5] }] },
    bench_press: { ms:1800, back:() => bench(34, 116, 82, 11) + col(134, 16, 112, -26, 5) + col(134, 16, 112, 26, 5), front:k => barbell([handC(k)[0], handC(k)[1] - 2], 34),
      f:[{ head:[110,70], neck:[98,74], hip:[56,75], el:[84,90,22], ha:[96,64,21], kn:[36,68,16], ft:[30,110,19] }, { head:[110,70], neck:[98,74], hip:[56,75], el:[100,54,20], ha:[98,34,21], kn:[36,68,16], ft:[30,110,19] }] },
    incline_db_press: { ms:1800, back:() => box(44, 74, 92, 99, -11, 11, 'eq', 3.5) + slab([52, 96], [94, 50], -11, 11) + col(58, 99, 112, 0, 6), front:k => dbs(k),
      f:[{ head:[98,52], neck:[88,60], hip:[60,92], el:[82,80,20], ha:[96,70,17], kn:[38,86,12], ft:[34,110,14] }, { head:[98,52], neck:[88,60], hip:[60,92], el:[100,52,16], ha:[110,36,11], kn:[38,86,12], ft:[34,110,14] }] },
    chest_press_machine: { ms:1700, back:k => seat(66) + col(130, 30, 112, 0, 6) + seg([130, 60, 0], [handC(k)[0] + 3, handC(k)[1], 0], 'eqs thin'), front:k => handles(k, 18),
      f:[{ head:[64,40], neck:[62,53], hip:[64,86], el:[56,70,19], ha:[74,62,17], kn:[88,86,9], ft:[90,110,9] }, { head:[64,40], neck:[62,53], hip:[64,86], el:[84,60,17], ha:[104,60,14], kn:[88,86,9], ft:[90,110,9] }] },
    pec_fly_machine: { ms:1800, ang:55, back:() => seat(66) + col(56, 20, 112, 0, 6), front:k => [k.el, k.el2].map(e => box(e[0] - 2.5, e[0] + 2.5, e[1] - 18, e[1] + 4, e[2] - 3, e[2] + 3, 'eq2', 3)).join(''),
      f:[{ head:[64,40], neck:[62,53], hip:[64,86], el:[66,58,30], ha:[70,42,32], kn:[88,86,9], ft:[90,110,9] }, { head:[64,40], neck:[62,53], hip:[64,86], el:[84,58,7], ha:[86,42,5], kn:[88,86,9], ft:[90,110,9] }] },
    push_up: { ms:1600, f:[PU_UP, PU_DN] },
    overhead_press: { ms:1800, front:k => barbell(handC(k), 30),
      f:[P({ el:[92,44,17], ha:[90,30,15], kn:[80,88,9], ft:[80,110,9] }), P({ el:[86,16,17], ha:[84,0,15], kn:[80,88,9], ft:[80,110,9] })] },
    db_shoulder_press: { ms:1800, back:() => seat(70), front:k => dbs(k),
      f:[{ head:[72,40], neck:[70,53], hip:[70,86], el:[72,58,22], ha:[72,44,19], kn:[94,86,9], ft:[96,110,9] }, { head:[72,40], neck:[70,53], hip:[70,86], el:[72,30,18], ha:[72,14,12], kn:[94,86,9], ft:[96,110,9] }] },
    lateral_raise: { ms:1700, ang:65, front:k => dbs(k),
      f:[P({ el:[81,47,13], ha:[82,63,14], kn:[79,88,8], ft:[79,110,8] }), P({ el:[80,38,29], ha:[80,33,44], kn:[79,88,8], ft:[79,110,8] })] },
    biceps_curl: { ms:1500, front:k => dbs(k), f:[P({ el:[81,48,12], ha:[83,64,12] }), P({ el:[81,48,12], ha:[94,36,11] })] },
    triceps_pushdown: { ms:1500, back:k => col(124, 2, 112, 0, 6) + cable([124, 4, 0], handC(k)), front:k => seg([handC(k)[0], handC(k)[1], -9], [handC(k)[0], handC(k)[1], 9], 'eqs bar'),
      f:[P({ el:[84,48,11], ha:[98,36,6], kn:[82,88,8], ft:[84,110,8] }), P({ el:[84,48,11], ha:[94,64,6], kn:[82,88,8], ft:[84,110,8] })] },
    dips: { ms:1700, back:() => [-15, 15].map(z => box(60, 106, 60, 64, z - 2, z + 2, 'eq2', 2) + col(64, 64, 112, z, 4) + col(102, 64, 112, z, 4)).join(''),
      f:[{ head:[90,24], neck:[84,34], hip:[82,66], el:[85,48,14], ha:[86,62,15], kn:[78,88,5], ft:[92,96,5] }, { head:[88,40], neck:[80,48], hip:[80,80], el:[68,54,14], ha:[86,62,15], kn:[76,100,5], ft:[90,106,5] }] },
    plank: { ms:2600, f:[{ head:[116,78], neck:[104,84], hip:[62,88], el:[104,106,10], ha:[120,108,8], kn:[42,98,6], ft:[22,108,6] },
                         { head:[116,77], neck:[104,83], hip:[62,85], el:[104,106,10], ha:[120,108,8], kn:[42,97,6], ft:[22,108,6] }] },
    crunch: { ms:1600, f:[LY, { ...LY, head:[42,78], neck:[52,88], el:[60,84,9], ha:[52,78,4] }] },
    russian_twist: { ms:1300, ang:25, front:k => kb([handC(k)[0] - 1, handC(k)[1] - 8, handC(k)[2]]),
      f:[{ head:[50,62], neck:[56,74], hip:[72,104], el:[70,84,12], ha:[84,86,16], el2:[72,82,-2], ha2:[84,86,10], kn:[92,84,8], ft:[108,94,8] },
         { head:[50,62], neck:[56,74], hip:[72,104], el:[72,82,2], ha:[84,86,-10], el2:[70,84,-12], ha2:[84,86,-16], kn:[92,84,8], ft:[108,94,8] }] },
    kettlebell_swing: { ms:1500, front:k => kb([handC(k)[0], handC(k)[1] - 2, 0]),
      f:[{ ...HINGE, el:[92,64,7], ha:[80,76,2], kn:[82,87,11], ft:[79,110,11] }, P({ el:[94,36,7], ha:[108,34,2], kn:[79,88,11], ft:[79,110,11] })] },
    farmer_walk: { ms:1400, front:k => dbs({ ha:[k.ha[0], k.ha[1] + 4, k.ha[2]], ha2:[k.ha2[0], k.ha2[1] + 4, k.ha2[2]] }),
      f:[{ ...ST, el:[81,48,14], ha:[83,64,15], kn:[86,86,6], ft:[90,110,6], kn2:[74,86,6], ft2:[68,110,6] }, { ...ST, el:[81,48,14], ha:[83,64,15], kn:[74,86,6], ft:[68,110,6], kn2:[86,86,6], ft2:[90,110,6] }] },
    burpee: { ms:3000, f:[P({ el:[84,44,11], ha:[86,30,11], kn:[79,88,8], ft:[79,110,8] }), { ...SQ_BOT, el:[92,74,13], ha:[96,106,14], kn:[86,90,8], ft:[79,110,8] }, { ...PU_UP, ft:[22,110,8] },
      { ...SQ_BOT, el:[92,74,13], ha:[96,106,14], kn:[86,90,8], ft:[79,110,8] }, P({ head:[82,6], neck:[80,19], hip:[79,52], el:[82,6,13], ha:[84,-8,12], kn:[79,76,8], ft:[79,98,8] })] },
    // Σχοινάκι: το σχοινί περνά από τα δύο χέρια και από ένα σημείο (rc) που γυρίζει γύρω από το σώμα
    jump_rope: { ms:1000, ang:30, front:k => { const a = pj(...k.ha), b = pj(...k.ha2), m = pj(k.rc[0], k.rc[1], 0);
        return `<path class="rope" d="M${f1(a[0])} ${f1(a[1])} Q${f1(2 * m[0] - (a[0] + b[0]) / 2)} ${f1(2 * m[1] - (a[1] + b[1]) / 2)} ${f1(b[0])} ${f1(b[1])}"/>`; },
      f:[{ head:[80,18], neck:[80,31], hip:[80,64], el:[78,48,13], ha:[84,62,17], kn:[80,88,6], ft:[80,110,6], rc:[80,-14] },
         { head:[80,13], neck:[80,26], hip:[80,59], el:[78,43,13], ha:[84,57,17], kn:[80,83,6], ft:[80,105,6], rc:[124,60] },
         { head:[80,6], neck:[80,19], hip:[80,52], el:[78,36,13], ha:[84,50,17], kn:[80,76,6], ft:[80,98,6], rc:[80,112] },
         { head:[80,13], neck:[80,26], hip:[80,59], el:[78,43,13], ha:[84,57,17], kn:[80,83,6], ft:[80,105,6], rc:[36,60] }] },
    heavy_bag: { ms:1500, back:() => seg([124, 0, 0], [124, 24, 0], 'cable') + box(113, 135, 24, 86, -11, 11, 'eq2', 9),
      f:[GUARD, { ...GUARD, el:[102,40,8], ha:[114,38,4] }, GUARD, { ...GUARD, el2:[100,40,8], ha2:[112,36,4] }] },
    shadow_boxing: { ms:1400, f:[GUARD, { ...GUARD, el:[102,40,8], ha:[118,38,4] }, GUARD, { ...GUARD, el2:[100,40,8], ha2:[116,36,4] }] },
    treadmill: { ms:800, back:() => box(28, 124, 108, 114, -13, 13, 'eq', 3) + [-12, 12].map(z => slab([118, 108], [126, 56], z - 1.5, z + 1.5, 'pad thin')).join('') + box(112, 132, 50, 56, -13, 13, 'eq', 3),
      f:[{ ...RUN1, ft:[88,98,6] }, { ...RUN2, ft2:[88,98,6] }] },
    // Γενικές κινήσεις (για ασκήσεις χωρίς δική τους σκηνή)
    _stand: { ms:2400, f:[ST, P({ hip:[79,65], neck:[80,32], head:[82,19] })] },
    _jump: { ms:1000, f:[{ ...SQ_BOT, head:[90,44], neck:[84,54], hip:[64,80], el:[66,64,11], ha:[58,72,11], kn:[86,90,9], ft:[79,110,9] }, P({ head:[82,4], neck:[80,17], hip:[79,50], el:[86,10,12], ha:[90,-4,11], kn:[79,74,8], ft:[79,96,8] })] },
    _run: { ms:800, f:[RUN1, RUN2] },
  };

  // ---------- Μύες ανά άσκηση ----------
  // Κομμάτια: up (πάνω κορμός: στήθος/πλάτη), core, uarm, farm, thigh, shin, glute, delt
  const MU = (p, s, np, ns) => ({ p: p.split(' ').filter(Boolean), s: s.split(' ').filter(Boolean), np, ns });
  const MUS = {
    squat_barbell: MU('thigh glute', 'core shin', 'Τετρακέφαλοι, Γλουτοί', 'Κορμός, Γάμπες'),
    goblet_squat: MU('thigh glute', 'core', 'Τετρακέφαλοι, Γλουτοί', 'Κορμός'),
    leg_press: MU('thigh glute', 'shin', 'Τετρακέφαλοι, Γλουτοί', 'Οπίσθιοι μηριαίοι'),
    leg_extension: MU('thigh', '', 'Τετρακέφαλοι', ''),
    leg_curl: MU('thigh', 'shin', 'Οπίσθιοι μηριαίοι', 'Γάμπες'),
    lunge_dumbbell: MU('thigh glute', 'core shin', 'Τετρακέφαλοι, Γλουτοί', 'Κορμός, Γάμπες'),
    romanian_deadlift: MU('thigh glute', 'core farm', 'Οπίσθιοι μηριαίοι, Γλουτοί', 'Οσφυϊκοί, Πήχεις'),
    deadlift: MU('up glute thigh', 'core farm', 'Πλάτη, Γλουτοί, Μηριαίοι', 'Οσφυϊκοί, Πήχεις'),
    hip_thrust: MU('glute', 'thigh core', 'Γλουτοί', 'Οπίσθιοι μηριαίοι, Κορμός'),
    calf_raise: MU('shin', '', 'Γάμπες', ''),
    box_jump: MU('thigh glute', 'shin', 'Τετρακέφαλοι, Γλουτοί', 'Γάμπες'),
    lat_pulldown: MU('up', 'uarm farm', 'Πλατύς ραχιαίος', 'Δικέφαλοι, Πήχεις'),
    seated_row: MU('up', 'uarm delt', 'Πλάτη', 'Δικέφαλοι, Ώμοι'),
    db_row: MU('up', 'uarm delt', 'Πλάτη', 'Δικέφαλοι, Ώμοι'),
    face_pull: MU('delt', 'up', 'Οπίσθιοι ώμοι', 'Πλάτη'),
    rowing_machine: MU('up thigh', 'uarm core', 'Πλάτη, Πόδια', 'Δικέφαλοι, Κορμός'),
    pull_up: MU('up', 'uarm farm', 'Πλατύς ραχιαίος', 'Δικέφαλοι, Πήχεις'),
    bench_press: MU('up', 'uarm delt', 'Στήθος', 'Τρικέφαλοι, Ώμοι'),
    incline_db_press: MU('up', 'delt uarm', 'Πάνω στήθος', 'Ώμοι, Τρικέφαλοι'),
    chest_press_machine: MU('up', 'uarm delt', 'Στήθος', 'Τρικέφαλοι, Ώμοι'),
    pec_fly_machine: MU('up', 'delt', 'Στήθος', 'Ώμοι'),
    push_up: MU('up', 'uarm core', 'Στήθος', 'Τρικέφαλοι, Κορμός'),
    overhead_press: MU('delt', 'uarm core', 'Ώμοι', 'Τρικέφαλοι, Κορμός'),
    db_shoulder_press: MU('delt', 'uarm', 'Ώμοι', 'Τρικέφαλοι'),
    lateral_raise: MU('delt', '', 'Πλάγιοι ώμοι', ''),
    biceps_curl: MU('uarm', 'farm', 'Δικέφαλοι', 'Πήχεις'),
    triceps_pushdown: MU('uarm', '', 'Τρικέφαλοι', ''),
    dips: MU('uarm', 'up delt', 'Τρικέφαλοι', 'Στήθος, Ώμοι'),
    plank: MU('core', 'delt glute', 'Κοιλιακοί', 'Ώμοι, Γλουτοί'),
    crunch: MU('core', '', 'Κοιλιακοί', ''),
    russian_twist: MU('core', '', 'Πλάγιοι κοιλιακοί', ''),
    kettlebell_swing: MU('glute thigh', 'core delt', 'Γλουτοί, Οπίσθιοι μηριαίοι', 'Κορμός, Ώμοι'),
    farmer_walk: MU('farm', 'delt core', 'Πήχεις (κράτημα)', 'Τραπεζοειδής, Κορμός'),
    burpee: MU('thigh up', 'core uarm', 'Πόδια, Στήθος', 'Κορμός, Τρικέφαλοι'),
    jump_rope: MU('shin', 'delt', 'Γάμπες', 'Ώμοι'),
    heavy_bag: MU('delt', 'uarm core', 'Ώμοι', 'Χέρια, Κορμός'),
    shadow_boxing: MU('delt', 'uarm core', 'Ώμοι', 'Χέρια, Κορμός'),
    treadmill: MU('thigh', 'shin glute', 'Πόδια', 'Γάμπες, Γλουτοί'),
  };

  // Κίνηση (exercise_library.motion) → σκηνή, για ασκήσεις χωρίς δική τους σκηνή ή για την επιλογή «Κίνηση» στη Διαχείριση
  const MOTION_SCENE = { stand:'_stand', squat:'squat_barbell', hinge:'romanian_deadlift', swing:'kettlebell_swing', pressup:'overhead_press',
    pulldown:'lat_pulldown', row:'seated_row', curl:'biceps_curl', pushdown:'triceps_pushdown', lateral:'lateral_raise', pressfwd:'chest_press_machine',
    lunge:'lunge_dumbbell', plank:'plank', pushup:'push_up', punch:'shadow_boxing', jump:'_jump', run:'_run', walk:'farmer_walk', legext:'leg_extension',
    legcurl:'leg_curl', legpress:'leg_press', calf:'calf_raise', crunch:'crunch', twist:'russian_twist', pullup:'pull_up', dips:'dips', hipthrust:'hip_thrust', burpee:'burpee' };
  const MOTION_LABELS = { stand:'Όρθια στάση', squat:'Κάθισμα', hinge:'Κάμψη ισχίου', swing:'Αιώρηση', pressup:'Πιέσεις πάνω',
    pulldown:'Έλξη προς τα κάτω', row:'Κωπηλατική', curl:'Κάμψη χεριών', pushdown:'Έκταση τρικεφάλων', lateral:'Ανύψωση χεριών',
    pressfwd:'Πιέσεις μπροστά', lunge:'Προβολή', plank:'Σανίδα', pushup:'Κάμψεις', punch:'Γροθιές', jump:'Άλματα', run:'Τρέξιμο',
    walk:'Περπάτημα', legext:'Εκτάσεις ποδιών', legcurl:'Κάμψεις ποδιών', legpress:'Πρέσα ποδιών', calf:'Γάμπες',
    crunch:'Κοιλιακοί', twist:'Περιστροφές κορμού', pullup:'Έλξεις μονόζυγου', dips:'Βυθίσεις', hipthrust:'Γέφυρα ισχίου', burpee:'Burpee' };
  const CODE = {};   // κωδικός βιβλιοθήκης → κίνηση (από τη βάση, setMap)
  const sceneOf = code => SCN[code] ? code : SCN[MOTION_SCENE[CODE[code]]] ? MOTION_SCENE[CODE[code]]
    : code && code.startsWith('__m_') && MOTION_SCENE[code.slice(4)] ? MOTION_SCENE[code.slice(4)] : '_stand';
  const musclesOf = code => MUS[code] || MUS[sceneOf(code)] || null;

  // ---------- Σχεδίαση ----------
  const L = (a, b, c, op) => `<line class="${c}" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"${op ? ` opacity="${op}"` : ''}/>`;
  function scene(sc, mu, k0, ang, ol) {
    const c = part => mu && mu.p.includes(part) ? ' p' : mu && mu.s.includes(part) ? ' s' : '';
    const A = (ang || 0) * Math.PI / 180; C = Math.cos(A); S = Math.sin(A);
    // Πλήρη σημεία και των δύο πλευρών: +z κοντινή, −z μακρινή (κατοπτρικά, εκτός αν δόθηκαν el2/ha2/kn2/ft2)
    const zd = (p, d) => p.length > 2 ? p[2] : d;
    const k = { head:k0.head, neck:k0.neck, hip:k0.hip };
    k.el = [k0.el[0], k0.el[1], zd(k0.el, SH)]; k.ha = [k0.ha[0], k0.ha[1], zd(k0.ha, SH)];
    k.kn = [k0.kn[0], k0.kn[1], zd(k0.kn, HP)]; k.ft = [k0.ft[0], k0.ft[1], zd(k0.ft, HP)];
    const mir = (two, one, d) => two ? [two[0], two[1], -zd(two, d)] : [one[0], one[1], -one[2]];
    k.el2 = mir(k0.el2, k.el, SH); k.ha2 = mir(k0.ha2, k.ha, SH); k.kn2 = mir(k0.kn2, k.kn, HP); k.ft2 = mir(k0.ft2, k.ft, HP);
    if (k0.rc) k.rc = k0.rc;
    const q = {}; for (const key of Object.keys(k)) q[key] = pj(k[key][0], k[key][1], k[key][2] || 0);
    const sh = s => pj(k.neck[0], k.neck[1], s * SH), hp = s => pj(k.hip[0], k.hip[1], s * HP);
    const near = C >= 0 ? 1 : -1, farOp = (.4 + .6 * (1 - Math.abs(C))).toFixed(2);
    const side = (sgn, op) => { const [e, h, n, f] = sgn > 0 ? ['el', 'ha', 'kn', 'ft'] : ['el2', 'ha2', 'kn2', 'ft2'];
      return { legs: L(hp(sgn), q[n], 'b' + c('thigh'), op) + L(q[n], q[f], 'b' + c('shin'), op),
               arms: L(sh(sgn), q[e], 'b' + c('uarm'), op) + L(q[e], q[h], 'b' + c('farm'), op) }; };
    const F = side(-near, farOp), N = side(near, '');
    const mid = lerp(q.neck, q.hip, .5);
    const fig = `${F.legs}${F.arms}
      ${L(hp(-1), hp(1), 'b t' + c('core'))}${L(sh(-1), sh(1), 'b t' + c('up'))}
      ${N.legs}${L(q.neck, mid, 'b t' + c('up'))}${L(mid, q.hip, 'b t' + c('core'))}
      ${c('glute') ? `<circle class="j${c('glute')}" cx="${f1(q.hip[0])}" cy="${f1(q.hip[1])}" r="6"/>` : ''}
      <circle class="hd" cx="${f1(q.head[0])}" cy="${f1(q.head[1])}" r="9.5"/>
      ${N.arms}
      ${c('delt') ? [sh(-1), sh(1)].map(p => `<circle class="j${c('delt')}" cx="${f1(p[0])}" cy="${f1(p[1])}" r="5.5"/>`).join('') : ''}`;
    // Περίγραμμα: η φιγούρα δύο φορές, από κάτω χοντρή σκούρα, από πάνω λεπτότερη ανοιχτή (ή στο χρώμα του μυός)
    return `<line class="floor" x1="2" y1="112.5" x2="158" y2="112.5"/>${sc.back ? sc.back(k) : ''}`
      + (ol ? `<g class="fig ol">${fig}</g><g class="fig olf">${fig}</g>` : `<g class="fig">${fig}</g>`) + (sc.front ? sc.front(k) : '');
  }
  const ease = t => 0.5 - 0.5 * Math.cos(Math.PI * t);
  function poseAt(sc, now) {
    const n = sc.f.length, seg = sc.ms / n, t = (now % sc.ms) / seg, i = Math.floor(t), a = sc.f[i], b = sc.f[(i + 1) % n], k = ease(t - i), o = {};
    for (const key of Object.keys(a)) o[key] = b[key] ? lerp(a[key], b[key], k) : a[key];
    return o;
  }
  function svg(code, big) {
    return `<svg class="stick${big ? ' big' : ''}" viewBox="2 -18 156 152" data-anim="${code || ''}" ${big ? 'data-ang="0" role="img" aria-label="Σύρετε δεξιά–αριστερά για περιστροφή"' : 'aria-hidden="true"'}><g class="dyn"></g></svg>`
      + (big ? '<div class="rot-hint">↔ Σύρε για να το δεις από άλλη γωνία</div>' : '');
  }
  function draw(el, now) {
    const code = el.dataset.anim, sc = SCN[sceneOf(code)];
    el.firstElementChild.innerHTML = scene(sc, musclesOf(code), poseAt(sc, now), (sc.ang || 0) + (+el.dataset.ang || 0), el.closest('.pic-outline'));
  }
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Περιστροφή με σύρσιμο στη μεγάλη προβολή (pointer events, και με αφή)
  let drag = null;
  document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('svg.stick.big'); if (!el) return;
    drag = { el, x: e.clientX, a: +el.dataset.ang || 0 }; try { el.setPointerCapture(e.pointerId); } catch {} });
  document.addEventListener('pointermove', e => { if (!drag) return; drag.el.dataset.ang = ((drag.a + (e.clientX - drag.x) * 1.2) % 360 + 360) % 360;
    if (reduce) draw(drag.el, 400); });
  const end = () => { drag = null; };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  let last = 0;
  function loop(now) {
    if (reduce || now - last > 33) { last = now; document.querySelectorAll('svg.stick[data-anim]').forEach(el => draw(el, reduce ? 400 : now)); }
    if (!reduce) requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  if (reduce) new MutationObserver(() => loop(0)).observe(document.documentElement, { childList: true, subtree: true });

  function setMap(map) { for (const [c, m] of Object.entries(map || {})) if (m && MOTION_SCENE[m]) CODE[c] = m; }
  // Μύες άσκησης για ετικέτες: { p: 'Στήθος', s: 'Τρικέφαλοι, Ώμοι' }
  function muscles(code) { const m = musclesOf(code); return m ? { p: m.np, s: m.ns } : null; }
  window.Stickman = { svg, setMap, muscles, motions: Object.keys(MOTION_SCENE), labels: MOTION_LABELS, codes: CODE,
    svgMotion: (motion, big) => svg('__m_' + motion, big) };
})();
