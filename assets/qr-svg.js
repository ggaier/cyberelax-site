/* Cyberelax Zero-Dependency ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level M, Versions 1..12)
 * Dual export: window.CyberelaxQR (browser) & module.exports (Node CommonJS).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.CyberelaxQR = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (function initGaloisTables() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) {
        x ^= 0x11d;
      }
    }
    for (var j = 255; j < 512; j++) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    var poly = [1];
    for (var i = 0; i < ecLen; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var rem = new Uint8Array(ecLen);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ rem[0];
      for (var j = 0; j < ecLen - 1; j++) {
        rem[j] = rem[j + 1];
      }
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (var k = 0; k < ecLen; k++) {
          rem[k] ^= gfMul(gen[k + 1], factor);
        }
      }
    }
    return rem;
  }

  // ISO/IEC 18004 Table 9 (ECC Level M) + Table E.1 alignment centers, Versions 1..12
  var VERSIONS_M = [
    null,
    { version: 1, totalCodewords: 26, dataCodewords: 16, ecPerBlock: 10, blocks: [[1, 16]], align: [] },
    { version: 2, totalCodewords: 44, dataCodewords: 28, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18] },
    { version: 3, totalCodewords: 70, dataCodewords: 44, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22] },
    { version: 4, totalCodewords: 100, dataCodewords: 64, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26] },
    { version: 5, totalCodewords: 134, dataCodewords: 86, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30] },
    { version: 6, totalCodewords: 172, dataCodewords: 108, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34] },
    { version: 7, totalCodewords: 196, dataCodewords: 124, ecPerBlock: 18, blocks: [[4, 31]], align: [6, 22, 38] },
    { version: 8, totalCodewords: 242, dataCodewords: 154, ecPerBlock: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42] },
    { version: 9, totalCodewords: 292, dataCodewords: 182, ecPerBlock: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46] },
    { version: 10, totalCodewords: 346, dataCodewords: 216, ecPerBlock: 26, blocks: [[4, 43], [1, 44]], align: [6, 28, 50] },
    { version: 11, totalCodewords: 404, dataCodewords: 254, ecPerBlock: 30, blocks: [[1, 50], [4, 51]], align: [6, 30, 54] },
    { version: 12, totalCodewords: 466, dataCodewords: 290, ecPerBlock: 22, blocks: [[6, 36], [2, 37]], align: [6, 32, 58] },
  ];

  function encodeUtf8(str) {
    var text = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text);
    }
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
        var next = text.charCodeAt(++i);
        var cp = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function selectVersion(byteLen) {
    for (var v = 1; v < VERSIONS_M.length; v++) {
      var spec = VERSIONS_M[v];
      var ccBits = v <= 9 ? 8 : 16;
      var neededBits = 4 + ccBits + byteLen * 8;
      if (neededBits <= spec.dataCodewords * 8) {
        return spec;
      }
    }
    throw new Error('QR payload exceeds Version 12 Level M capacity (' + byteLen + ' bytes)');
  }

  function buildDataCodewords(bytes, spec) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    }

    // Mode indicator: Byte (0100)
    pushBits(0x4, 4);
    // Character count indicator
    pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
    // Payload bytes
    for (var i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    var capacityBits = spec.dataCodewords * 8;
    // Terminator (up to 4 zero bits)
    var termLen = Math.min(4, capacityBits - bits.length);
    pushBits(0, termLen);
    // Pad to byte boundary
    while (bits.length % 8 !== 0) {
      bits.push(0);
    }

    var codewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k++) {
        val = (val << 1) | bits[b + k];
      }
      codewords.push(val);
    }

    // Pad codewords alternating 0xEC, 0x11
    var padToggle = true;
    while (codewords.length < spec.dataCodewords) {
      codewords.push(padToggle ? 0xec : 0x11);
      padToggle = !padToggle;
    }
    return codewords;
  }

  function interleaveBlocks(dataCodewords, spec) {
    var dataBlocks = [];
    var ecBlocks = [];
    var offset = 0;
    var maxDataLen = 0;

    for (var g = 0; g < spec.blocks.length; g++) {
      var count = spec.blocks[g][0];
      var dataLen = spec.blocks[g][1];
      if (dataLen > maxDataLen) maxDataLen = dataLen;
      for (var c = 0; c < count; c++) {
        var slice = dataCodewords.slice(offset, offset + dataLen);
        offset += dataLen;
        dataBlocks.push(slice);
        ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
      }
    }

    var result = [];
    for (var i = 0; i < maxDataLen; i++) {
      for (var b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) {
          result.push(dataBlocks[b][i]);
        }
      }
    }
    for (var e = 0; e < spec.ecPerBlock; e++) {
      for (var b2 = 0; b2 < ecBlocks.length; b2++) {
        result.push(ecBlocks[b2][e]);
      }
    }
    return result;
  }

  function bchFormatInfo(ecIndicatorBits, maskPattern) {
    var data = ((ecIndicatorBits & 0x3) << 3) | (maskPattern & 0x7);
    var rem = data;
    for (var i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    return (((data << 10) | rem) ^ 0x5412) & 0x7fff;
  }

  function bchVersionInfo(version) {
    var rem = version;
    for (var i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    return ((version << 12) | rem) & 0x3ffff;
  }

  function createGrid(size, fill) {
    var grid = new Array(size);
    for (var r = 0; r < size; r++) {
      grid[r] = new Array(size);
      for (var c = 0; c < size; c++) {
        grid[r][c] = fill;
      }
    }
    return grid;
  }

  function drawFunctionPatterns(spec) {
    var size = 17 + 4 * spec.version;
    var modules = createGrid(size, 0);
    var isFunc = createGrid(size, false);

    function setFunc(r, c, dark) {
      modules[r][c] = dark ? 1 : 0;
      isFunc[r][c] = true;
    }

    function drawFinder(top, left) {
      for (var dy = -1; dy <= 7; dy++) {
        var r = top + dy;
        if (r < 0 || r >= size) continue;
        for (var dx = -1; dx <= 7; dx++) {
          var c = left + dx;
          if (c < 0 || c >= size) continue;
          var inBox = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
          var dist = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
          var dark = inBox && (dist === 3 || dist <= 1);
          setFunc(r, c, dark);
        }
      }
    }

    // 3 Finder patterns + 1-module separators
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (var i = 8; i < size - 8; i++) {
      var dark = i % 2 === 0;
      setFunc(6, i, dark);
      setFunc(i, 6, dark);
    }

    // Alignment patterns
    var centers = spec.align;
    for (var ai = 0; ai < centers.length; ai++) {
      for (var aj = 0; aj < centers.length; aj++) {
        var cy = centers[ai];
        var cx = centers[aj];
        if (isFunc[cy][cx]) continue;
        for (var dy = -2; dy <= 2; dy++) {
          for (var dx = -2; dx <= 2; dx++) {
            var d = Math.max(Math.abs(dx), Math.abs(dy));
            setFunc(cy + dy, cx + dx, d !== 1);
          }
        }
      }
    }

    // Reserve format info slots + dark module
    drawFormatBits(modules, isFunc, size, 0, true);

    // Version information (versions >= 7)
    if (spec.version >= 7) {
      var vBits = bchVersionInfo(spec.version);
      for (var vi = 0; vi < 18; vi++) {
        var bit = ((vBits >>> vi) & 1) === 1;
        var row = Math.floor(vi / 3);
        var col = size - 11 + (vi % 3);
        setFunc(row, col, bit);
        setFunc(col, row, bit);
      }
    }

    return { size: size, modules: modules, isFunc: isFunc };
  }

  function drawFormatBits(modules, isFunc, size, maskPattern, markFunction) {
    // ECC Level M indicator bits = 00 (0)
    var bits = bchFormatInfo(0, maskPattern);

    function setBit(r, c, bitIndex) {
      var dark = ((bits >>> bitIndex) & 1) === 1 ? 1 : 0;
      modules[r][c] = dark;
      if (markFunction) isFunc[r][c] = true;
    }

    // Copy 1: around top-left finder
    for (var i = 0; i <= 5; i++) setBit(8, i, 14 - i);
    setBit(8, 7, 8);
    setBit(8, 8, 7);
    setBit(7, 8, 6);
    for (var j = 0; j <= 5; j++) setBit(5 - j, 8, 5 - j);

    // Copy 2: bottom-left & top-right
    for (var k = 0; k < 7; k++) setBit(size - 1 - k, 8, 14 - k);
    modules[size - 8][8] = 1;
    if (markFunction) isFunc[size - 8][8] = true;
    for (var m = 0; m < 8; m++) setBit(8, size - 8 + m, 7 - m);
  }

  function placeCodewords(modules, isFunc, size, codewords) {
    var bitIndex = 0;
    var totalBits = codewords.length * 8;
    var upward = true;

    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var step = 0; step < size; step++) {
        var row = upward ? size - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var col = right - dx;
          if (isFunc[row][col]) continue;
          var bit = 0;
          if (bitIndex < totalBits) {
            bit = (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          }
          modules[row][col] = bit;
          bitIndex++;
        }
      }
      upward = !upward;
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function applyMask(baseModules, isFunc, size, mask) {
    var grid = createGrid(size, 0);
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var val = baseModules[r][c];
        if (!isFunc[r][c] && maskBit(mask, r, c)) {
          val ^= 1;
        }
        grid[r][c] = val;
      }
    }
    drawFormatBits(grid, isFunc, size, mask, false);
    return grid;
  }

  function evaluatePenalty(grid, size) {
    var penalty = 0;
    var darkCount = 0;

    // Rule 1: 5+ consecutive modules in row/col
    for (var r = 0; r < size; r++) {
      var rowRun = 1;
      var colRun = 1;
      darkCount += grid[r][0];
      for (var c = 1; c < size; c++) {
        darkCount += grid[r][c];
        if (grid[r][c] === grid[r][c - 1]) {
          rowRun++;
          if (rowRun === 5) penalty += 3;
          else if (rowRun > 5) penalty += 1;
        } else {
          rowRun = 1;
        }
        if (grid[c][r] === grid[c - 1][r]) {
          colRun++;
          if (colRun === 5) penalty += 3;
          else if (colRun > 5) penalty += 1;
        } else {
          colRun = 1;
        }
      }
    }

    // Rule 2: 2x2 same-color blocks
    for (var r2 = 0; r2 < size - 1; r2++) {
      for (var c2 = 0; c2 < size - 1; c2++) {
        var v = grid[r2][c2];
        if (v === grid[r2][c2 + 1] && v === grid[r2 + 1][c2] && v === grid[r2 + 1][c2 + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 3: finder-like 1:1:3:1:1 with 4 light modules on either side
    function matchesFinderSeq(line, idx) {
      var p1 =
        line[idx] === 1 && line[idx + 1] === 0 && line[idx + 2] === 1 &&
        line[idx + 3] === 1 && line[idx + 4] === 1 && line[idx + 5] === 0 &&
        line[idx + 6] === 1 && line[idx + 7] === 0 && line[idx + 8] === 0 &&
        line[idx + 9] === 0 && line[idx + 10] === 0;
      var p2 =
        line[idx] === 0 && line[idx + 1] === 0 && line[idx + 2] === 0 &&
        line[idx + 3] === 0 && line[idx + 4] === 1 && line[idx + 5] === 0 &&
        line[idx + 6] === 1 && line[idx + 7] === 1 && line[idx + 8] === 1 &&
        line[idx + 9] === 0 && line[idx + 10] === 1;
      return p1 || p2;
    }

    var colLine = new Array(size);
    for (var r3 = 0; r3 < size; r3++) {
      for (var i = 0; i <= size - 11; i++) {
        if (matchesFinderSeq(grid[r3], i)) penalty += 40;
      }
      for (var cr = 0; cr < size; cr++) colLine[cr] = grid[cr][r3];
      for (var j = 0; j <= size - 11; j++) {
        if (matchesFinderSeq(colLine, j)) penalty += 40;
      }
    }

    // Rule 4: dark ratio deviation from 50%
    var total = size * size;
    var pct = (darkCount * 100) / total;
    var k = Math.floor(Math.abs(pct - 50) / 5);
    penalty += k * 10;

    return penalty;
  }

  function generateQrMatrix(text) {
    var bytes = encodeUtf8(text);
    var spec = selectVersion(bytes.length);
    var dataCodewords = buildDataCodewords(bytes, spec);
    var fullCodewords = interleaveBlocks(dataCodewords, spec);
    var base = drawFunctionPatterns(spec);
    placeCodewords(base.modules, base.isFunc, base.size, fullCodewords);

    var bestMask = 0;
    var bestPenalty = Infinity;
    var bestGrid = null;
    for (var m = 0; m < 8; m++) {
      var candidate = applyMask(base.modules, base.isFunc, base.size, m);
      var score = evaluatePenalty(candidate, base.size);
      if (score < bestPenalty) {
        bestPenalty = score;
        bestMask = m;
        bestGrid = candidate;
      }
    }
    return bestGrid;
  }

  function escapeAttr(val) {
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderQrSvg(text, options) {
    var opts = options || {};
    var matrix = generateQrMatrix(text);
    var n = matrix.length;
    var quiet = typeof opts.quietZone === 'number' && opts.quietZone >= 0 ? opts.quietZone : 4;
    var viewSize = n + quiet * 2;
    var pixelSize = typeof opts.size === 'number' && opts.size > 0 ? opts.size : 220;
    var fg = opts.fg || '#0f1214';
    var bg = opts.bg || '#ffffff';
    var label = opts.ariaLabel || 'QR Code';

    var pathParts = [];
    for (var r = 0; r < n; r++) {
      var row = matrix[r];
      var c = 0;
      while (c < n) {
        if (row[c]) {
          var start = c;
          while (c < n && row[c]) c++;
          var run = c - start;
          pathParts.push('M' + (start + quiet) + ',' + (r + quiet) + 'h' + run + 'v1h-' + run + 'z');
        } else {
          c++;
        }
      }
    }

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + escapeAttr(label) + '" ' +
      'width="' + pixelSize + '" height="' + pixelSize + '" ' +
      'viewBox="0 0 ' + viewSize + ' ' + viewSize + '" shape-rendering="crispEdges">' +
      '<rect width="' + viewSize + '" height="' + viewSize + '" fill="' + escapeAttr(bg) + '"/>' +
      '<path d="' + pathParts.join('') + '" fill="' + escapeAttr(fg) + '"/>' +
      '</svg>'
    );
  }

  return {
    generateQrMatrix: generateQrMatrix,
    renderQrSvg: renderQrSvg,
    _internals: {
      VERSIONS_M: VERSIONS_M,
      rsComputeRemainder: rsComputeRemainder,
      bchFormatInfo: bchFormatInfo,
      bchVersionInfo: bchVersionInfo,
    },
  };
});
