// Pure logic: draw, link codec, phone check. Classic script (works from file://) that also loads in Node tests.
(function (g) {
  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /**
   * ids: participant ids. exclusions: [[giver, receiver], ...] pairs that are not allowed.
   * Returns {ok:true, assignment:{giver: receiver}} or {ok:false, reason, id?}
   * reason: 'tooFew' | 'noOptions' (id can't draw anyone) | 'noGiver' (nobody can draw id) | 'impossible'
   */
  function draw(ids, exclusions = [], rng = Math.random) {
    if (ids.length < 2) return { ok: false, reason: 'tooFew' };
    const banned = new Set(exclusions.map(([a, b]) => a + '\u0000' + b));
    const allowed = new Map(ids.map(a => [a, ids.filter(b => b !== a && !banned.has(a + '\u0000' + b))]));
    for (const a of ids) if (!allowed.get(a).length) return { ok: false, reason: 'noOptions', id: a };
    for (const b of ids) if (!ids.some(a => allowed.get(a).includes(b))) return { ok: false, reason: 'noGiver', id: b };

    // Most constrained giver first; exhaustive backtracking, so a failure means no valid draw exists.
    // shortcut: exponential worst case on huge, nearly-impossible inputs; fine for party-sized groups (<~60).
    const order = shuffle([...ids], rng).sort((a, b) => allowed.get(a).length - allowed.get(b).length);
    const used = new Set();
    const assignment = {};
    const go = i => {
      if (i === order.length) return true;
      const a = order[i];
      for (const b of shuffle([...allowed.get(a)], rng)) {
        if (used.has(b)) continue;
        used.add(b);
        assignment[a] = b;
        if (go(i + 1)) return true;
        used.delete(b);
      }
      delete assignment[a];
      return false;
    };
    return go(0) ? { ok: true, assignment } : { ok: false, reason: 'impossible' };
  }

  // Obfuscation only (XOR + base64url): hides the name from a glance at the URL, not from someone determined.
  const KEY = new TextEncoder().encode('mikolaj-2026');
  const xor = bytes => bytes.map((b, i) => b ^ KEY[i % KEY.length]);

  function encode(obj) {
    const bytes = xor(new TextEncoder().encode(JSON.stringify(obj)));
    let s = '';
    for (const c of bytes) s += String.fromCharCode(c);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decode(str) {
    try {
      const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
      const obj = JSON.parse(new TextDecoder().decode(xor(Uint8Array.from(s, c => c.charCodeAt(0)))));
      return obj && typeof obj.r === 'string' && typeof obj.g === 'string' ? obj : null;
    } catch {
      return null;
    }
  }

  // "+48 600-111 222" -> "+48600111222"; null if not international E.164-ish.
  function normalizePhone(s) {
    const p = String(s).replace(/[\s\-().]/g, '');
    return /^\+[1-9]\d{6,14}$/.test(p) ? p : null;
  }

  // One person per line: "Ana +55 11 91234-5678", "Ana, +55...", "Ana<TAB>+55...", or just "Ana".
  function parseList(text) {
    return String(text).split(/\r?\n/).map(line => {
      const m = line.match(/(\+?\d[\d\s\-().]*)$/);
      const phone = m ? m[1].trim() : '';
      const name = (m ? line.slice(0, m.index) : line).replace(/^[\s\-*•\d.)]+(?=\D)|[\s,;:|\t-]+$/g, '').trim();
      return { name, phone };
    }).filter(p => p.name);
  }

  g.SS = { draw, encode, decode, normalizePhone, parseList };
})(globalThis);
