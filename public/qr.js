/* Watch Kit — a small QR code maker (no library). window.WKQR.make(text) → { size, get(x, y) } or null if too long.
   Bytes mode, versions 1–9. make(text, 'L') uses the lightest error correction: fewer, bigger squares, which a small
   camera reads more easily off a screen (up to 230 bytes); the default 'M' holds up to 180. */
(function () {
  'use strict'
  // per version: [ecc codewords per block, [blocks, data codewords each], …]
  var M = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]]]
  var L = [null, [7, [1, 19]], [10, [1, 34]], [15, [1, 55]], [20, [1, 80]], [26, [1, 108]], [18, [2, 68]], [20, [2, 78]], [24, [2, 97]], [30, [2, 116]]]
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]]
  var EXP = [], LOG = []
  ;(function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d } for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255] })()
  function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0 }
  function ecc(data, n) {                                     // Reed–Solomon remainder
    var gen = [1], i, j
    for (i = 0; i < n; i++) { var g = []; for (j = 0; j <= gen.length; j++) g[j] = (j < gen.length ? mul(gen[j], EXP[i]) : 0) ^ (j ? gen[j - 1] : 0); gen = g }
    // gen is lowest power first; work with highest first
    gen.reverse()
    var rem = []; for (i = 0; i < n; i++) rem.push(0)
    for (i = 0; i < data.length; i++) {
      var f = data[i] ^ rem.shift(); rem.push(0)
      for (j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f)
    }
    return rem
  }
  function utf8(s) { var o = [], e = unescape(encodeURIComponent(s)); for (var i = 0; i < e.length; i++) o.push(e.charCodeAt(i)); return o }
  function bch(v, gen, bits) { var r = v << bits, top = 1 << bits; for (var hb = 31; hb >= 0; hb--) if (r >>> hb & 1) { if (hb < bits) break; r ^= gen << (hb - bits) } return r & (top - 1) }

  function make(text, level) {
    var T = level === 'L' ? L : M, fmt = level === 'L' ? 1 : 0, bytes = utf8(text), ver = 0, v, i, j
    for (v = 1; v <= 9; v++) { var cap = 0; for (i = 1; i < T[v].length; i++) cap += T[v][i][0] * T[v][i][1]; if (bytes.length + 2 <= cap) { ver = v; break } }
    if (!ver) return null
    var spec = T[ver], nEcc = spec[0], blocks = [], total = 0
    for (i = 1; i < spec.length; i++) for (j = 0; j < spec[i][0]; j++) { blocks.push(spec[i][1]); total += spec[i][1] }
    // the bit stream: mode 0100, length (8 bits), the bytes, terminator, pad
    var bits = []
    function put(val, n) { for (var k = n - 1; k >= 0; k--) bits.push(val >>> k & 1) }
    put(4, 4); put(bytes.length, 8); bytes.forEach(function (b) { put(b, 8) })
    for (i = 0; i < 4 && bits.length < total * 8; i++) bits.push(0)
    while (bits.length % 8) bits.push(0)
    var data = []; for (i = 0; i < bits.length; i += 8) { var b = 0; for (j = 0; j < 8; j++) b = b << 1 | bits[i + j]; data.push(b) }
    for (i = 0; data.length < total; i++) data.push(i % 2 ? 0x11 : 0xec)
    // split into blocks, add error correction, interleave
    var dBlocks = [], eBlocks = [], at = 0, maxD = 0
    blocks.forEach(function (n) { var d = data.slice(at, at + n); at += n; dBlocks.push(d); eBlocks.push(ecc(d, nEcc)); if (n > maxD) maxD = n })
    var words = []
    for (i = 0; i < maxD; i++) dBlocks.forEach(function (d) { if (i < d.length) words.push(d[i]) })
    for (i = 0; i < nEcc; i++) eBlocks.forEach(function (e) { words.push(e[i]) })

    var n = 17 + 4 * ver, mod = [], fn = []
    for (i = 0; i < n; i++) { mod.push(new Array(n).fill(0)); fn.push(new Array(n).fill(0)) }
    function set(x, y, dark) { if (x < 0 || y < 0 || x >= n || y >= n) return; mod[y][x] = dark ? 1 : 0; fn[y][x] = 1 }
    function finder(cx, cy) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4) } }
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4)
    var al = ALIGN[ver]
    for (i = 0; i < al.length; i++) for (j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
    for (i = 8; i < n - 8; i++) { if (!fn[6][i]) set(i, 6, i % 2 === 0); if (!fn[i][6]) set(6, i, i % 2 === 0) }
    set(8, n - 8, true)                                         // the dark module
    // reserve the format areas (filled per mask below)
    for (i = 0; i < 9; i++) { if (!fn[8][i]) set(i, 8, false); if (!fn[i][8]) set(8, i, false) }
    for (i = 0; i < 8; i++) { set(n - 1 - i, 8, false); if (!fn[n - 1 - i][8]) set(8, n - 1 - i, false) }
    if (ver >= 7) {
      var vi = ver << 12 | bch(ver, 0x1f25, 12)
      for (i = 0; i < 18; i++) { var bit = vi >>> i & 1, a = Math.floor(i / 3), c = i % 3 + n - 11; set(a, c, bit); set(c, a, bit) }
    }
    // place the data, zig-zag from the bottom right
    var stream = []; words.forEach(function (w) { for (var k = 7; k >= 0; k--) stream.push(w >>> k & 1) })
    var idx = 0, up = true
    for (var x = n - 1; x > 0; x -= 2) {
      if (x === 6) x = 5
      for (var s = 0; s < n; s++) {
        var y = up ? n - 1 - s : s
        for (var k = 0; k < 2; k++) { var xx = x - k; if (!fn[y][xx]) { mod[y][xx] = idx < stream.length ? stream[idx] : 0; idx++ } }
      }
      up = !up
    }
    var MASK = [
      function (x, y) { return (x + y) % 2 === 0 }, function (x, y) { return y % 2 === 0 }, function (x, y) { return x % 3 === 0 },
      function (x, y) { return (x + y) % 3 === 0 }, function (x, y) { return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0 },
      function (x, y) { return x * y % 2 + x * y % 3 === 0 }, function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0 }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0 }
    ]
    function build(m) {
      var g = mod.map(function (r) { return r.slice() }), x, y
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (!fn[y][x] && MASK[m](x, y)) g[y][x] ^= 1
      var f = (fmt << 3 | m), fb = (f << 10 | bch(f, 0x537, 10)) ^ 0x5412        // level M is 00, L is 01
      for (var i = 0; i < 15; i++) {
        var bit = fb >>> i & 1
        // copy one: around the top-left finder
        if (i < 6) g[i][8] = bit; else if (i === 6) g[7][8] = bit; else if (i === 7) g[8][8] = bit; else if (i === 8) g[8][7] = bit; else g[8][14 - i] = bit
        // copy two: split between the other two finders
        if (i < 8) g[8][n - 1 - i] = bit; else g[n - 15 + i][8] = bit
      }
      return g
    }
    function penalty(g) {
      var p = 0, x, y, k, dark = 0
      for (y = 0; y < n; y++) for (k = 0; k < 2; k++) {
        var run = 0, last = -1
        for (x = 0; x < n; x++) { var c = k ? g[x][y] : g[y][x]; if (c === last) { run++; if (run === 5) p += 3; else if (run > 5) p++ } else { last = c; run = 1 } }
      }
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c2 = g[y][x]; if (c2 === g[y][x + 1] && c2 === g[y + 1][x] && c2 === g[y + 1][x + 1]) p += 3 }
      var pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], rev = pat.slice().reverse()
      for (y = 0; y < n; y++) for (x = 0; x <= n - 11; x++) for (k = 0; k < 2; k++) {
        var a = true, b = true
        for (var t = 0; t < 11; t++) { var c3 = k ? g[x + t][y] : g[y][x + t]; if (c3 !== pat[t]) a = false; if (c3 !== rev[t]) b = false }
        if (a) p += 40; if (b) p += 40
      }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) dark += g[y][x]
      p += Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10
      return p
    }
    var best = null, bestP = Infinity
    for (var m = 0; m < 8; m++) { var g = build(m), pp = penalty(g); if (pp < bestP) { bestP = pp; best = g } }
    return { size: n, version: ver, get: function (x, y) { return best[y][x] === 1 } }
  }
  /* an SVG picture of the code, with the quiet border it needs */
  function svg(text, px, level) {
    var q = make(text, level); if (!q) return ''
    var n = q.size, d = ''
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.get(x, y)) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (n + 8) + ' ' + (n + 8) + '" width="' + (px || 220) + '" height="' + (px || 220) + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>'
  }
  var api = { make: make, svg: svg }
  if (typeof window !== 'undefined') window.WKQR = api
  if (typeof module !== 'undefined') module.exports = api
})()
