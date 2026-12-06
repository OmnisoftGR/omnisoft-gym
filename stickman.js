// Εικονογράμματα ασκήσεων (SVG, χωρίς εξωτερικά αρχεία).
// Πλάγια φιγούρα με χοντρές γραμμές πάνω στον εξοπλισμό της άσκησης· τα κομμάτια του σώματος που δουλεύουν χρωματίζονται
// (κόκκινο = κύριοι μύες, κεχριμπαρί = βοηθητικοί). Κάθε σκηνή = λίστα «στάσεων» (keyframes) που εναλλάσσονται ομαλά.
// Σημεία: head, neck (ώμος), hip, el/ha (αγκώνας/χέρι), kn/ft (γόνατο/πόδι) και προαιρετικά el2/ha2, kn2/ft2 (πίσω χέρι/πόδι).
// Χώρος σχεδίασης 160×120, δάπεδο στο y=112. Το ίδιο API με πριν: Stickman.svg(code, big), setMap, motions, labels, codes, svgMotion, muscles.
(function () {
  const ST = { head:[82,18], neck:[80,31], hip:[79,64], el:[81,48], ha:[83,64], kn:[79,88], ft:[79,110] };
  const P = (o, b) => Object.assign(JSON.parse(JSON.stringify(b || ST)), o || {});
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

  // Περιστροφή γύρω από τον κάθετο άξονα (x=80) στη μεγάλη προβολή: ROT.c/s = συν/ημ γωνίας, sc = κλίμακα εξοπλισμού (ψευδο-3D)
  const ROT = { c: 1, s: 0, sc: 1 };
  const gx = X => 80 + (X - 80) / ROT.sc;   // θέση στην οθόνη → συντεταγμένη μέσα στην «πατημένη» ομάδα εξοπλισμού
  // ---------- Εξοπλισμός ----------
  const R = (x, y, w, h, c = 'eq', r = 3) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const Ln = (x1, y1, x2, y2, c = 'eqs') => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const plate = (p, r = 11) => { if (!ROT.s) return `<circle class="eq2" cx="${p[0]}" cy="${p[1]}" r="${r}"/><circle class="eq" cx="${p[0]}" cy="${p[1]}" r="${r * .38}"/>`;
    // Μπάρα με δύο δίσκους στα άκρα (βάθος ±18)
    const X = 80 + (p[0] - 80) * ROT.c, xs = [X - 18 * ROT.s, X + 18 * ROT.s].map(gx), rx = Math.max(r * Math.abs(ROT.c), 2.5) / ROT.sc;
    return `<line class="eqs" x1="${xs[0]}" y1="${p[1]}" x2="${xs[1]}" y2="${p[1]}"/>` + xs.map(x => `<ellipse class="eq2" cx="${x}" cy="${p[1]}" rx="${rx}" ry="${r}"/>`).join(''); };
  const db1 = p => `<rect class="eq2" x="${p[0] - 7}" y="${p[1] - 3}" width="14" height="6" rx="3"/><rect class="eq2" x="${p[0] - 8}" y="${p[1] - 6}" width="5" height="12" rx="2"/><rect class="eq2" x="${p[0] + 3}" y="${p[1] - 6}" width="5" height="12" rx="2"/>`;
  // Αλτήρας σε κάθε χέρι (βάθος ±9, όπως τα χέρια)
  const db = p => !ROT.s ? db1(p) : [80 + (p[0] - 80) * ROT.c - 9 * ROT.s, 80 + (p[0] - 80) * ROT.c + 9 * ROT.s].map(X => db1([gx(X), p[1]])).join('');
  const kb = p => `<circle class="eq2" cx="${p[0]}" cy="${p[1] + 8}" r="7"/><path class="eqs thin" d="M${p[0] - 4} ${p[1] + 3} Q${p[0]} ${p[1] - 4} ${p[0] + 4} ${p[1] + 3}"/>`;
  const cable = (from, to) => `<line class="cable" x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}"/><circle class="eq" cx="${from[0]}" cy="${from[1]}" r="4"/>`;
  const bench = (x1, x2, y = 84) => R(x1, y, x2 - x1, 7, 'eq', 3.5) + R(x1 + 6, y + 7, 5, 112 - y - 7, 'eq2', 2) + R(x2 - 11, y + 7, 5, 112 - y - 7, 'eq2', 2);
  const seat = (x, y = 86, back = true) => R(x - 14, y, 30, 7, 'eq', 3.5) + R(x - 2, y + 7, 6, 112 - y - 7, 'eq2', 2) + (back ? R(x - 18, y - 38, 7, 42, 'eq', 3.5) : '');
  const frame = (x = 132) => R(x, 2, 6, 110, 'eq2', 2);

  // ---------- Σκηνές ανά άσκηση βιβλιοθήκης ----------
  // f: στάσεις · ms: διάρκεια κύκλου · back(k): εξοπλισμός πίσω από τη φιγούρα · front(k): μπροστά (π.χ. βάρος στο χέρι)
  const SQ_TOP = P({ head:[84,18], el:[66,44], ha:[72,30] }), SQ_BOT = { head:[98,44], neck:[87,54], hip:[60,82], el:[74,68], ha:[80,54], kn:[86,90], ft:[79,110] };
  const HINGE = { head:[112,42], neck:[101,48], hip:[72,64], el:[102,64], ha:[103,80], kn:[82,87], ft:[79,110] };
  const RUN1 = { head:[86,18], neck:[82,31], hip:[78,63], el:[70,46], ha:[80,56], el2:[92,44], ha2:[100,34], kn:[94,80], ft:[88,100], kn2:[70,86], ft2:[58,104] };
  const RUN2 = { head:[86,18], neck:[82,31], hip:[78,63], el:[92,44], ha:[100,34], el2:[70,46], ha2:[80,56], kn:[70,86], ft:[58,104], kn2:[94,80], ft2:[88,100] };
  const PU_UP = { head:[114,60], neck:[102,66], hip:[62,80], el:[102,88], ha:[102,110], kn:[42,94], ft:[22,110] };
  const PU_DN = { head:[114,84], neck:[102,90], hip:[62,96], el:[88,96], ha:[102,110], kn:[42,102], ft:[22,110] };
  const LY = { head:[30,98], neck:[42,102], hip:[74,104], el:[54,96], ha:[46,92], kn:[92,84], ft:[106,108] };
  const GUARD = { head:[84,20], neck:[80,32], hip:[76,64], el:[90,48], ha:[96,36], el2:[86,46], ha2:[92,30], kn:[90,88], ft:[96,110], kn2:[68,88], ft2:[62,110] };
  const SCN = {
    squat_barbell: { ms:2000, f:[SQ_TOP, SQ_BOT], back:k => plate([k.neck[0] - 6, k.neck[1] - 1], 13) },
    goblet_squat: { ms:2000, f:[P({ el:[90,46], ha:[92,36] }), { ...SQ_BOT, el:[100,64], ha:[100,52] }], front:k => kb([k.ha[0] + 2, k.ha[1] - 2]) },
    leg_press: { ms:1900, back:k => `<line class="eqs pad" x1="28" y1="60" x2="58" y2="100"/>` + R(40, 100, 34, 7, 'eq', 3.5) + R(54, 107, 6, 5, 'eq2', 2)
        + `<line class="eqs wide" x1="${k.ft[0] + 1}" y1="${k.ft[1] - 14}" x2="${k.ft[0] + 9}" y2="${k.ft[1] + 9}"/>` + Ln(104, 50, 136, 108, 'eqs rail'),
      f:[{ head:[30,58], neck:[40,68], hip:[62,92], el:[56,82], ha:[66,96], kn:[76,72], ft:[98,78] }, { head:[30,58], neck:[40,68], hip:[62,92], el:[56,82], ha:[66,96], kn:[84,78], ft:[104,64] }] },
    leg_extension: { ms:1700, back:k => seat(70) + `<circle class="eq2" cx="${k.ft[0] + 2}" cy="${k.ft[1] + 6}" r="5"/>`,
      f:[{ head:[68,40], neck:[66,53], hip:[68,86], el:[72,70], ha:[80,88], kn:[92,86], ft:[94,108] }, { head:[68,40], neck:[66,53], hip:[68,86], el:[72,70], ha:[80,88], kn:[92,86], ft:[114,80] }] },
    leg_curl: { ms:1700, back:k => seat(70) + `<circle class="eq2" cx="${k.ft[0] + 2}" cy="${k.ft[1] + 7}" r="5"/>` + R(86, 74, 14, 7, 'eq', 3.5),
      f:[{ head:[68,40], neck:[66,53], hip:[68,86], el:[72,70], ha:[80,88], kn:[92,86], ft:[114,80] }, { head:[68,40], neck:[66,53], hip:[68,86], el:[72,70], ha:[80,88], kn:[92,86], ft:[90,108] }] },
    lunge_dumbbell: { ms:2000, front:k => db([k.ha[0], k.ha[1] + 4]),
      f:[P({ kn2:[78,88], ft2:[76,110], kn:[84,88], ft:[86,110] }), { head:[82,32], neck:[80,45], hip:[78,78], el:[80,62], ha:[82,78], kn:[100,80], ft:[102,110], kn2:[62,102], ft2:[44,108] }] },
    romanian_deadlift: { ms:2100, front:k => plate(k.ha, 11), f:[P({ el:[82,48], ha:[84,64] }), HINGE] },
    deadlift: { ms:2200, front:k => plate(k.ha, 12),
      f:[{ head:[110,46], neck:[99,52], hip:[70,76], el:[98,72], ha:[98,99], kn:[92,88], ft:[80,110] }, P({ el:[82,48], ha:[84,66] })] },
    hip_thrust: { ms:1800, back:k => bench(4, 40, 70), front:k => plate([k.hip[0] + 2, k.hip[1] - 10], 11),
      f:[{ head:[22,62], neck:[34,74], hip:[60,100], el:[46,88], ha:[58,92], kn:[82,84], ft:[90,110] }, { head:[22,62], neck:[34,74], hip:[62,76], el:[48,82], ha:[60,72], kn:[86,78], ft:[90,110] }] },
    calf_raise: { ms:1400, back:k => R(64, 104, 34, 8, 'eq', 2) + R(68, 6, 6, 106, 'eq2', 2) + R(66, k.neck[1] - 6, 24, 6, 'eq', 3),
      f:[P({ el:[84,44], ha:[86,30], ft:[80,103] }, { ...ST, head:[82,11], neck:[80,24], hip:[79,57], kn:[79,81] }), P({ el:[84,38], ha:[86,24], ft:[80,103] }, { ...ST, head:[82,4], neck:[80,17], hip:[79,50], kn:[79,75] })] },
    box_jump: { ms:2200, back:() => R(98, 84, 34, 28, 'eq', 3),
      f:[{ ...SQ_BOT, head:[90,44], neck:[84,54], hip:[64,80], el:[66,64], ha:[58,72] }, { head:[96,4], neck:[94,17], hip:[92,48], el:[104,28], ha:[112,16], kn:[106,62], ft:[106,80] },
         { head:[118,38], neck:[112,49], hip:[98,72], el:[120,56], ha:[126,46], kn:[118,72], ft:[114,84] }] },
    lat_pulldown: { ms:1800, back:k => frame(124) + R(70, 2, 60, 6, 'eq2', 3) + seat(70, 88, false) + R(88, 68, 16, 8, 'eq', 4) + cable([76, 7], k.ha),
      front:k => R(k.ha[0] - 15, k.ha[1] - 2.5, 30, 5, 'eq2', 2.5),
      f:[{ head:[72,40], neck:[72,52], hip:[70,84], el:[80,28], ha:[76,12], kn:[94,82], ft:[96,110] }, { head:[70,40], neck:[71,52], hip:[70,84], el:[58,64], ha:[72,48], kn:[94,82], ft:[96,110] }] },
    seated_row: { ms:1800, back:k => R(36, 98, 52, 7, 'eq', 3.5) + R(110, 86, 8, 26, 'eq', 2) + frame(136) + cable([136, 74], k.ha),
      front:k => R(k.ha[0] - 2.5, k.ha[1] - 8, 5, 16, 'eq2', 2.5),
      f:[{ head:[72,56], neck:[66,66], hip:[52,96], el:[86,74], ha:[104,76], kn:[80,82], ft:[108,96] }, { head:[58,52], neck:[58,64], hip:[52,96], el:[42,74], ha:[66,76], kn:[80,82], ft:[108,96] }] },
    db_row: { ms:1700, back:() => bench(64, 116, 84), front:k => db(k.ha),
      f:[{ head:[106,50], neck:[94,58], hip:[56,62], el:[94,74], ha:[94,92], el2:[96,70], ha2:[98,82], kn:[52,86], ft:[46,110] },
         { head:[106,50], neck:[94,58], hip:[56,62], el:[80,52], ha:[90,70], el2:[96,70], ha2:[98,82], kn:[52,86], ft:[46,110] }] },
    face_pull: { ms:1700, back:k => frame(134) + cable([134, 26], k.ha), front:k => R(k.ha[0] - 2.5, k.ha[1] - 8, 5, 16, 'eq2', 2.5),
      f:[P({ el:[100,34], ha:[118,28], kn2:[74,88], ft2:[70,110], kn:[86,88], ft:[90,110] }), P({ el:[66,26], ha:[94,22], kn2:[74,88], ft2:[70,110], kn:[86,88], ft:[90,110] })] },
    rowing_machine: { ms:2000, back:k => R(20, 104, 110, 6, 'eq', 3) + R(118, 84, 20, 22, 'eq2', 6) + R(k.hip[0] - 9, 98, 20, 6, 'eq', 3) + cable([124, 92], k.ha),
      f:[{ head:[84,60], neck:[76,70], hip:[62,96], el:[90,80], ha:[104,84], kn:[80,74], ft:[100,98] }, { head:[30,56], neck:[38,66], hip:[40,96], el:[42,86], ha:[58,82], kn:[68,90], ft:[100,98] }] },
    pull_up: { ms:1800, back:() => R(40, 6, 84, 6, 'eq2', 3) + R(40, 6, 6, 106, 'eq2', 2) + R(118, 6, 6, 106, 'eq2', 2),
      f:[{ head:[88,30], neck:[80,36], hip:[80,68], el:[80,22], ha:[80,9], kn:[76,90], ft:[84,104] }, { head:[88,8], neck:[80,18], hip:[80,50], el:[68,22], ha:[80,9], kn:[76,72], ft:[84,86] }] },
    bench_press: { ms:1800, back:() => bench(34, 116, 82) + R(134, 16, 5, 96, 'eq2', 2) + Ln(134, 30, 125, 30), front:k => plate([k.ha[0], k.ha[1] - 2]),
      f:[{ head:[110,70], neck:[98,74], hip:[56,75], el:[84,90], ha:[96,64], kn:[36,68], ft:[30,110] }, { head:[110,70], neck:[98,74], hip:[56,75], el:[100,54], ha:[98,34], kn:[36,68], ft:[30,110] }] },
    incline_db_press: { ms:1800, back:() => R(44, 92, 30, 7, 'eq', 3.5) + `<rect class="eq" x="56" y="44" width="8" height="60" rx="4" transform="rotate(48 60 74)"/>` + R(56, 99, 6, 13, 'eq2', 2), front:k => db(k.ha),
      f:[{ head:[98,52], neck:[88,60], hip:[60,92], el:[82,80], ha:[96,70], kn:[38,86], ft:[34,110] }, { head:[98,52], neck:[88,60], hip:[60,92], el:[100,52], ha:[110,36], kn:[38,86], ft:[34,110] }] },
    chest_press_machine: { ms:1700, back:k => seat(66) + frame(130) + Ln(130, 60, k.ha[0] + 3, k.ha[1], 'eqs thin'), front:k => R(k.ha[0] - 2.5, k.ha[1] - 9, 5, 18, 'eq2', 2.5),
      f:[{ head:[64,40], neck:[62,53], hip:[64,86], el:[56,70], ha:[74,62], kn:[88,86], ft:[90,110] }, { head:[64,40], neck:[62,53], hip:[64,86], el:[84,60], ha:[104,60], kn:[88,86], ft:[90,110] }] },
    pec_fly_machine: { ms:1800, back:() => seat(66) + frame(130), front:k => R(k.el[0] - 3, k.el[1] - 16, 6, 22, 'eq2', 3),
      f:[{ head:[64,40], neck:[62,53], hip:[64,86], el:[44,58], ha:[46,42], kn:[88,86], ft:[90,110] }, { head:[64,40], neck:[62,53], hip:[64,86], el:[86,58], ha:[88,42], kn:[88,86], ft:[90,110] }] },
    push_up: { ms:1600, f:[PU_UP, PU_DN] },
    overhead_press: { ms:1800, front:k => plate(k.ha, 11),
      f:[P({ el:[92,44], ha:[90,30], kn2:[76,88], ft2:[74,110], kn:[83,88], ft:[85,110] }), P({ el:[86,16], ha:[84,0], kn2:[76,88], ft2:[74,110], kn:[83,88], ft:[85,110] })] },
    db_shoulder_press: { ms:1800, back:() => seat(70), front:k => db(k.ha),
      f:[{ head:[72,40], neck:[70,53], hip:[70,86], el:[84,58], ha:[82,44], kn:[94,86], ft:[96,110] }, { head:[72,40], neck:[70,53], hip:[70,86], el:[80,30], ha:[78,14], kn:[94,86], ft:[96,110] }] },
    lateral_raise: { ms:1700, both:true, front:k => db(k.ha) + db(k.ha2),
      f:[{ head:[80,18], neck:[80,31], hip:[80,64], el:[72,47], ha:[70,63], el2:[88,47], ha2:[90,63], kn:[75,88], ft:[74,110], kn2:[85,88], ft2:[86,110] },
         { head:[80,18], neck:[80,31], hip:[80,64], el:[66,34], ha:[51,32], el2:[94,34], ha2:[109,32], kn:[75,88], ft:[74,110], kn2:[85,88], ft2:[86,110] }] },
    biceps_curl: { ms:1500, front:k => db(k.ha), f:[P({ el:[82,48], ha:[84,64] }), P({ el:[82,48], ha:[94,36] })] },
    triceps_pushdown: { ms:1500, back:k => frame(124) + cable([124, 4], k.ha), front:k => R(k.ha[0] - 6, k.ha[1] - 2, 12, 4, 'eq2', 2),
      f:[P({ el:[84,48], ha:[98,36], kn2:[76,88], ft2:[74,110], kn:[83,88], ft:[85,110] }), P({ el:[84,48], ha:[94,64], kn2:[76,88], ft2:[74,110], kn:[83,88], ft:[85,110] })] },
    dips: { ms:1700, back:() => R(64, 60, 40, 5, 'eq2', 2.5) + R(98, 60, 5, 52, 'eq2', 2) + R(66, 60, 5, 52, 'eq', 2),
      f:[{ head:[90,24], neck:[84,34], hip:[82,66], el:[85,48], ha:[86,62], kn:[78,88], ft:[92,96] }, { head:[88,40], neck:[80,48], hip:[80,80], el:[68,54], ha:[86,62], kn:[76,100], ft:[90,106] }] },
    plank: { ms:2600, f:[{ head:[116,78], neck:[104,84], hip:[62,88], el:[104,106], ha:[120,108], kn:[42,98], ft:[22,108] }, { head:[116,77], neck:[104,83], hip:[62,85], el:[104,106], ha:[120,108], kn:[42,97], ft:[22,108] }] },
    crunch: { ms:1600, f:[LY, { ...LY, head:[42,78], neck:[52,88], el:[60,84], ha:[52,78] }] },
    russian_twist: { ms:1300, front:k => kb([k.ha[0] - 1, k.ha[1] - 8]),
      f:[{ head:[50,62], neck:[56,74], hip:[72,104], el:[70,84], ha:[86,84], kn:[92,84], ft:[108,94] }, { head:[50,62], neck:[56,74], hip:[72,104], el:[62,90], ha:[58,100], kn:[92,84], ft:[108,94] }] },
    kettlebell_swing: { ms:1500, front:k => kb([k.ha[0], k.ha[1] - 2]),
      f:[{ ...HINGE, el:[92,64], ha:[80,76] }, P({ el:[94,36], ha:[108,34] })] },
    farmer_walk: { ms:1400, front:k => db([k.ha[0], k.ha[1] + 4]),
      f:[{ ...ST, el:[81,48], ha:[83,64], kn:[86,86], ft:[90,110], kn2:[74,86], ft2:[68,110] }, { ...ST, el:[81,48], ha:[83,64], kn:[74,86], ft:[68,110], kn2:[86,86], ft2:[90,110] }] },
    burpee: { ms:3000, f:[P({ el:[84,44], ha:[86,30] }), { ...SQ_BOT, el:[92,74], ha:[96,106] }, PU_UP, { ...SQ_BOT, el:[92,74], ha:[96,106] }, P({ head:[82,6], neck:[80,19], hip:[79,52], el:[82,6], ha:[84,-8], kn:[79,76], ft:[79,98] })] },
    jump_rope: { ms:900, both:true, front:k => `<path class="rope" d="M${k.ha[0]} ${k.ha[1]} Q${k.rc[0]} ${k.rc[1]} ${k.ha2[0]} ${k.ha2[1]}"/>`,
      f:[{ head:[80,18], neck:[80,31], hip:[80,64], el:[72,48], ha:[66,62], el2:[88,48], ha2:[94,62], kn:[76,88], ft:[75,110], kn2:[84,88], ft2:[85,110], rc:[80,-30] },
         { head:[80,8], neck:[80,21], hip:[80,54], el:[72,38], ha:[66,52], el2:[88,38], ha2:[94,52], kn:[76,78], ft:[75,100], kn2:[84,78], ft2:[85,100], rc:[80,150] }] },
    heavy_bag: { ms:1500, back:() => Ln(124, 0, 124, 24, 'cable') + R(114, 24, 22, 62, 'eq2', 9),
      f:[GUARD, { ...GUARD, el:[102,40], ha:[114,38] }, GUARD, { ...GUARD, el2:[100,40], ha2:[112,36] }] },
    shadow_boxing: { ms:1400, f:[GUARD, { ...GUARD, el:[102,40], ha:[118,38] }, GUARD, { ...GUARD, el2:[100,40], ha2:[116,36] }] },
    treadmill: { ms:800, back:() => R(28, 108, 96, 6, 'eq', 3) + `<rect class="eq2" x="118" y="56" width="6" height="56" rx="3" transform="rotate(14 121 84)"/>` + R(112, 50, 20, 6, 'eq', 3),
      f:[{ ...RUN1, ft:[88,98] }, { ...RUN2, ft2:[88,98] }] },
    // Γενικές κινήσεις (για ασκήσεις χωρίς δική τους σκηνή)
    _stand: { ms:2400, f:[ST, P({ hip:[79,65], neck:[80,32], head:[82,19] })] },
    _jump: { ms:1000, f:[{ ...SQ_BOT, head:[90,44], neck:[84,54], hip:[64,80], el:[66,64], ha:[58,72] }, P({ head:[82,4], neck:[80,17], hip:[79,50], el:[86,10], ha:[90,-4], kn:[79,74], ft:[79,96] })] },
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
  const L = (a, b, c) => `<line class="${c}" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>`;
  function scene(sc, mu, k0, ang) {
    const c = part => mu && mu.p.includes(part) ? ' p' : mu && mu.s.includes(part) ? ' s' : '';
    const A = (ang || 0) * Math.PI / 180, C = Math.cos(A), S = Math.sin(A);
    ROT.c = C; ROT.s = Math.abs(S) < 1e-3 ? 0 : S; ROT.sc = Math.sign(C || 1) * Math.max(Math.abs(C), .18);
    // Βάθος: τα χέρια/πόδια της μιας πλευράς +z, της άλλης −z· στις μετωπικές σκηνές (both) όλα στο 0
    const k = { ...k0 }; if (!k.el2) { k.el2 = k.el; k.ha2 = k.ha; } if (!k.kn2) { k.kn2 = k.kn; k.ft2 = k.ft; }
    const ZA = sc.both ? 0 : 9, ZL = sc.both ? 0 : 6, Z = { el: ZA, ha: ZA, el2: -ZA, ha2: -ZA, kn: ZL, ft: ZL, kn2: -ZL, ft2: -ZL, neckA: ZA, neckB: -ZA, hipA: ZL, hipB: -ZL };
    const pj = (p, z = 0) => [80 + (p[0] - 80) * C + z * S, p[1]];
    const q = {}; for (const key of Object.keys(k)) q[key] = pj(k[key], Z[key] || 0);
    const sh = z => pj(k.neck, z), hp = z => pj(k.hip, z);
    const near = C >= 0 ? 1 : -1, far = sc.both ? '' : ' far';
    const side = (sgn, cls) => { const a = sgn > 0 ? ['el', 'ha', 'kn', 'ft'] : ['el2', 'ha2', 'kn2', 'ft2'];
      return { legs: L(hp(sgn * ZL), q[a[2]], 'b' + cls + c('thigh')) + L(q[a[2]], q[a[3]], 'b' + cls + c('shin')),
               arms: L(sh(sgn * ZA), q[a[0]], 'b' + cls + c('uarm')) + L(q[a[0]], q[a[1]], 'b' + cls + c('farm')) }; };
    const F = side(-near, far), N = side(near, '');
    const mid = lerp(q.neck, q.hip, .5);
    const eq = h => h ? (ROT.sc === 1 ? h : `<g transform="translate(80 0) scale(${ROT.sc.toFixed(3)} 1) translate(-80 0)">${h}</g>`) : '';
    return `<line class="floor" x1="2" y1="112.5" x2="158" y2="112.5"/>${eq(sc.back && sc.back(k))}<g class="fig">${F.legs}${F.arms}
      ${N.legs}${L(q.neck, mid, 'b t' + c('up'))}${L(mid, q.hip, 'b t' + c('core'))}
      ${c('glute') ? `<circle class="j${c('glute')}" cx="${q.hip[0]}" cy="${q.hip[1]}" r="7.5"/>` : ''}
      <circle class="hd" cx="${q.head[0]}" cy="${q.head[1]}" r="9.5"/>
      ${N.arms}
      ${c('delt') ? `<circle class="j${c('delt')}" cx="${q.neck[0]}" cy="${q.neck[1]}" r="7"/>` : ''}</g>${eq(sc.front && sc.front(k))}`;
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
  // Περιστροφή με σύρσιμο στη μεγάλη προβολή (pointer events, και με αφή)
  let drag = null;
  document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('svg.stick.big'); if (!el) return;
    drag = { el, x: e.clientX, a: +el.dataset.ang || 0 }; try { el.setPointerCapture(e.pointerId); } catch {} });
  document.addEventListener('pointermove', e => { if (!drag) return; drag.el.dataset.ang = ((drag.a + (e.clientX - drag.x) * 1.2) % 360 + 360) % 360;
    if (reduce) draw(drag.el, 400); });
  const end = () => { drag = null; };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  function draw(el, now) {
    const code = el.dataset.anim, name = sceneOf(code), sc = SCN[name];
    el.firstElementChild.innerHTML = scene(sc, musclesOf(code), poseAt(sc, now), +el.dataset.ang || 0);
  }
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
