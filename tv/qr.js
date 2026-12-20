/* Pure-JS ISO/IEC 18004 QR Code encoder (Byte mode, versions 1-15, ECC L/M/Q/H).
 * ES5-safe, zero external dependencies, DOM-safe SVG rendering via createElementNS.
 */
(function (root) {
  'use strict';

  var MIN_VERSION = 1;
  var MAX_VERSION = 15;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* ECC ordinal and 2-bit format indicator (ISO/IEC 18004 Table 12). */
  var ECC = {
    L: { ordinal: 0, formatBits: 1 },
    M: { ordinal: 1, formatBits: 0 },
    Q: { ordinal: 2, formatBits: 3 },
    H: { ordinal: 3, formatBits: 2 }
  };

  /* Error correction codewords per block, indexed by [ecc.ordinal][version]. */
  var ECC_CODEWORDS_PER_BLOCK = [
    [-1,  7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22], /* L */
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24], /* M */
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30], /* Q */
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24]  /* H */
  ];

  /* Number of error correction blocks, indexed by [ecc.ordinal][version]. */
  var NUM_ERROR_CORRECTION_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4,  4,  4,  4,  4,  6], /* L */
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5,  5,  8,  9,  9, 10], /* M */
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8,  8, 10, 12, 16, 12], /* Q */
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18]  /* H */
  ];

  var PENALTY_N1 = 3;
  var PENALTY_N2 = 3;
  var PENALTY_N3 = 40;
  var PENALTY_N4 = 10;

  function toUtf8Bytes(str) {
    var bytes = [];
    var i = 0;
    var len = str.length;
    while (i < len) {
      var code = str.charCodeAt(i++);
      if (code >= 0xD800 && code <= 0xDBFF && i < len) {
        var next = str.charCodeAt(i);
        if (next >= 0xDC00 && next <= 0xDFFF) {
          code = 0x10000 + ((code - 0xD800) << 10) + (next - 0xDC00);
          i++;
        } else {
          code = 0xFFFD;
        }
      } else if (code >= 0xD800 && code <= 0xDFFF) {
        code = 0xFFFD;
      }

      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xC0 | (code >> 6));
        bytes.push(0x80 | (code & 0x3F));
      } else if (code < 0x10000) {
        bytes.push(0xE0 | (code >> 12));
        bytes.push(0x80 | ((code >> 6) & 0x3F));
        bytes.push(0x80 | (code & 0x3F));
      } else {
        bytes.push(0xF0 | (code >> 18));
        bytes.push(0x80 | ((code >> 12) & 0x3F));
        bytes.push(0x80 | ((code >> 6) & 0x3F));
        bytes.push(0x80 | (code & 0x3F));
      }
    }
    return bytes;
  }

  function getNumRawDataModules(ver) {
    var result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) {
        result -= 36;
      }
    }
    return result;
  }

  function getNumDataCodewords(ver, ecc) {
    return Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[ecc.ordinal][ver] *
      NUM_ERROR_CORRECTION_BLOCKS[ecc.ordinal][ver];
  }

  function getAlignmentPatternPositions(ver) {
    if (ver === 1) return [];
    var numAlign = Math.floor(ver / 7) + 2;
    var step = (ver === 32) ? 26 : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    var result = [6];
    for (var pos = ver * 4 + 10; result.length < numAlign; pos -= step) {
      result.splice(1, 0, pos);
    }
    return result;
  }

  function getBit(x, i) {
    return ((x >>> i) & 1) !== 0;
  }

  function appendBits(val, len, buf) {
    for (var i = len - 1; i >= 0; i--) {
      buf.push((val >>> i) & 1);
    }
  }

  /* GF(256) multiplication with irreducible polynomial 0x11D. */
  function rsMultiply(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsComputeDivisor(degree) {
    var result = [];
    var i, j;
    for (i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);

    var rootVal = 1;
    for (i = 0; i < degree; i++) {
      for (j = 0; j < result.length; j++) {
        result[j] = rsMultiply(result[j], rootVal);
        if (j + 1 < result.length) {
          result[j] ^= result[j + 1];
        }
      }
      rootVal = rsMultiply(rootVal, 0x02);
    }
    return result;
  }

  function rsComputeRemainder(data, divisor) {
    var result = [];
    var i, j;
    for (i = 0; i < divisor.length; i++) result.push(0);
    for (i = 0; i < data.length; i++) {
      var factor = data[i] ^ result.shift();
      result.push(0);
      for (j = 0; j < divisor.length; j++) {
        result[j] ^= rsMultiply(divisor[j], factor);
      }
    }
    return result;
  }

  function addEccAndInterleave(data, ver, ecc) {
    var numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecc.ordinal][ver];
    var blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecc.ordinal][ver];
    var rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    var numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    var shortBlockLen = Math.floor(rawCodewords / numBlocks);

    var blocks = [];
    var rsDiv = rsComputeDivisor(blockEccLen);
    var i, j, k = 0;
    for (i = 0; i < numBlocks; i++) {
      var datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      var dat = data.slice(k, k + datLen);
      k += datLen;
      var eccBytes = rsComputeRemainder(dat, rsDiv);
      if (i < numShortBlocks) {
        dat.push(0);
      }
      blocks.push(dat.concat(eccBytes));
    }

    var result = [];
    var totalLen = blocks[0].length;
    for (i = 0; i < totalLen; i++) {
      for (j = 0; j < blocks.length; j++) {
        if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) {
          result.push(blocks[j][i]);
        }
      }
    }
    return result;
  }

  function makeGrid(size) {
    var grid = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      for (var x = 0; x < size; x++) row.push(false);
      grid.push(row);
    }
    return grid;
  }

  function setFunctionModule(modules, isFunc, x, y, isDark) {
    modules[y][x] = isDark;
    isFunc[y][x] = true;
  }

  function drawFinderPattern(modules, isFunc, size, cx, cy) {
    for (var dy = -4; dy <= 4; dy++) {
      for (var dx = -4; dx <= 4; dx++) {
        var dist = Math.max(Math.abs(dx), Math.abs(dy));
        var xx = cx + dx;
        var yy = cy + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
          setFunctionModule(modules, isFunc, xx, yy, dist !== 2 && dist !== 4);
        }
      }
    }
  }

  function drawAlignmentPattern(modules, isFunc, cx, cy) {
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        setFunctionModule(
          modules, isFunc, cx + dx, cy + dy,
          Math.max(Math.abs(dx), Math.abs(dy)) !== 1
        );
      }
    }
  }

  function drawFormatBits(modules, isFunc, size, ecc, mask) {
    var data = (ecc.formatBits << 3) | mask;
    var rem = data;
    var i;
    for (i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    var bits = ((data << 10) | rem) ^ 0x5412;

    /* First copy around top-left finder. */
    for (i = 0; i <= 5; i++) setFunctionModule(modules, isFunc, 8, i, getBit(bits, i));
    setFunctionModule(modules, isFunc, 8, 7, getBit(bits, 6));
    setFunctionModule(modules, isFunc, 8, 8, getBit(bits, 7));
    setFunctionModule(modules, isFunc, 7, 8, getBit(bits, 8));
    for (i = 9; i < 15; i++) setFunctionModule(modules, isFunc, 14 - i, 8, getBit(bits, i));

    /* Second copy split between top-right and bottom-left finders. */
    for (i = 0; i < 8; i++) setFunctionModule(modules, isFunc, size - 1 - i, 8, getBit(bits, i));
    for (i = 8; i < 15; i++) setFunctionModule(modules, isFunc, 8, size - 15 + i, getBit(bits, i));

    /* Always-dark module. */
    setFunctionModule(modules, isFunc, 8, size - 8, true);
  }

  function drawVersionBits(modules, isFunc, size, ver) {
    if (ver < 7) return;
    var rem = ver;
    var i;
    for (i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    }
    var bits = (ver << 12) | rem;
    for (i = 0; i < 18; i++) {
      var color = getBit(bits, i);
      var a = size - 11 + (i % 3);
      var b = Math.floor(i / 3);
      setFunctionModule(modules, isFunc, a, b, color);
      setFunctionModule(modules, isFunc, b, a, color);
    }
  }

  function drawFunctionPatterns(modules, isFunc, size, ver, ecc) {
    var i, j;
    for (i = 0; i < size; i++) {
      setFunctionModule(modules, isFunc, 6, i, i % 2 === 0);
      setFunctionModule(modules, isFunc, i, 6, i % 2 === 0);
    }

    drawFinderPattern(modules, isFunc, size, 3, 3);
    drawFinderPattern(modules, isFunc, size, size - 4, 3);
    drawFinderPattern(modules, isFunc, size, 3, size - 4);

    var alignPos = getAlignmentPatternPositions(ver);
    var numAlign = alignPos.length;
    for (i = 0; i < numAlign; i++) {
      for (j = 0; j < numAlign; j++) {
        if (!((i === 0 && j === 0) ||
              (i === 0 && j === numAlign - 1) ||
              (i === numAlign - 1 && j === 0))) {
          drawAlignmentPattern(modules, isFunc, alignPos[i], alignPos[j]);
        }
      }
    }

    drawFormatBits(modules, isFunc, size, ecc, 0);
    drawVersionBits(modules, isFunc, size, ver);
  }

  function drawCodewords(modules, isFunc, size, data) {
    var i = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          var upward = ((right + 1) & 2) === 0;
          var y = upward ? (size - 1 - vert) : vert;
          if (!isFunc[y][x] && i < data.length * 8) {
            modules[y][x] = getBit(data[i >>> 3], 7 - (i & 7));
            i++;
          }
        }
      }
    }
  }

  function applyMask(modules, isFunc, size, mask) {
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        if (isFunc[y][x]) continue;
        var invert = false;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (invert) modules[y][x] = !modules[y][x];
      }
    }
  }

  function finderPenaltyAddHistory(runLen, history, size) {
    if (history[0] === 0) runLen += size;
    history.pop();
    history.unshift(runLen);
  }

  function finderPenaltyCountPatterns(history, size) {
    var n = history[1];
    var core = n > 0 && history[2] === n && history[3] === n * 3 &&
      history[4] === n && history[5] === n;
    return (core && history[0] >= n * 4 && history[6] >= n ? 1 : 0) +
      (core && history[6] >= n * 4 && history[0] >= n ? 1 : 0);
  }

  function finderPenaltyTerminateAndCount(currentRunColor, currentRunLen, history, size) {
    if (currentRunColor) {
      finderPenaltyAddHistory(currentRunLen, history, size);
      currentRunLen = 0;
    }
    currentRunLen += size;
    finderPenaltyAddHistory(currentRunLen, history, size);
    return finderPenaltyCountPatterns(history, size);
  }

  function getPenaltyScore(modules, size) {
    var result = 0;
    var x, y, runColor, runLen, history;

    /* Rule 1 & 3: rows. */
    for (y = 0; y < size; y++) {
      runColor = false;
      runLen = 0;
      history = [0, 0, 0, 0, 0, 0, 0];
      for (x = 0; x < size; x++) {
        if (modules[y][x] === runColor) {
          runLen++;
          if (runLen === 5) result += PENALTY_N1;
          else if (runLen > 5) result++;
        } else {
          finderPenaltyAddHistory(runLen, history, size);
          if (!runColor) result += finderPenaltyCountPatterns(history, size) * PENALTY_N3;
          runColor = modules[y][x];
          runLen = 1;
        }
      }
      result += finderPenaltyTerminateAndCount(runColor, runLen, history, size) * PENALTY_N3;
    }

    /* Rule 1 & 3: columns. */
    for (x = 0; x < size; x++) {
      runColor = false;
      runLen = 0;
      history = [0, 0, 0, 0, 0, 0, 0];
      for (y = 0; y < size; y++) {
        if (modules[y][x] === runColor) {
          runLen++;
          if (runLen === 5) result += PENALTY_N1;
          else if (runLen > 5) result++;
        } else {
          finderPenaltyAddHistory(runLen, history, size);
          if (!runColor) result += finderPenaltyCountPatterns(history, size) * PENALTY_N3;
          runColor = modules[y][x];
          runLen = 1;
        }
      }
      result += finderPenaltyTerminateAndCount(runColor, runLen, history, size) * PENALTY_N3;
    }

    /* Rule 2: 2x2 blocks of the same color. */
    for (y = 0; y < size - 1; y++) {
      for (x = 0; x < size - 1; x++) {
        var c = modules[y][x];
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
          result += PENALTY_N2;
        }
      }
    }

    /* Rule 4: balance of dark and light modules. */
    var dark = 0;
    for (y = 0; y < size; y++) {
      for (x = 0; x < size; x++) {
        if (modules[y][x]) dark++;
      }
    }
    var total = size * size;
    var k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += k * PENALTY_N4;
    return result;
  }

  function encode(text, opts) {
    opts = opts || {};
    var eccKey = String(opts.ecc || 'M').toUpperCase();
    var ecc = ECC[eccKey] || ECC.M;
    var minVer = typeof opts.minVersion === 'number' ? Math.max(MIN_VERSION, opts.minVersion) : MIN_VERSION;
    var maxVer = typeof opts.maxVersion === 'number' ? Math.min(MAX_VERSION, opts.maxVersion) : MAX_VERSION;
    var bytes = toUtf8Bytes(String(text));

    var ver = 0;
    var dataCapBytes = 0;
    var countBits = 8;
    for (var v = minVer; v <= maxVer; v++) {
      countBits = v <= 9 ? 8 : 16;
      var neededBits = 4 + countBits + bytes.length * 8;
      var cap = getNumDataCodewords(v, ecc);
      if (neededBits <= cap * 8 && bytes.length < (1 << countBits)) {
        ver = v;
        dataCapBytes = cap;
        break;
      }
    }
    if (!ver) {
      throw new Error('QR data too long for supported versions (1-' + maxVer + ')');
    }

    var bb = [];
    var i;
    appendBits(0x4, 4, bb); /* Byte mode */
    appendBits(bytes.length, countBits, bb);
    for (i = 0; i < bytes.length; i++) {
      appendBits(bytes[i], 8, bb);
    }

    var dataCapBits = dataCapBytes * 8;
    appendBits(0, Math.min(4, dataCapBits - bb.length), bb);
    appendBits(0, (8 - (bb.length % 8)) % 8, bb);
    for (var pad = 0xEC; bb.length < dataCapBits; pad ^= 0xEC ^ 0x11) {
      appendBits(pad, 8, bb);
    }

    var dataCodewords = [];
    for (i = 0; i < dataCapBytes; i++) dataCodewords.push(0);
    for (i = 0; i < bb.length; i++) {
      dataCodewords[i >>> 3] |= bb[i] << (7 - (i & 7));
    }

    var allCodewords = addEccAndInterleave(dataCodewords, ver, ecc);
    var size = ver * 4 + 17;
    var modules = makeGrid(size);
    var isFunc = makeGrid(size);
    drawFunctionPatterns(modules, isFunc, size, ver, ecc);
    drawCodewords(modules, isFunc, size, allCodewords);

    var bestMask = 0;
    if (typeof opts.mask === 'number' && opts.mask >= 0 && opts.mask <= 7) {
      bestMask = opts.mask | 0;
    } else {
      var minPenalty = Infinity;
      for (var m = 0; m < 8; m++) {
        applyMask(modules, isFunc, size, m);
        drawFormatBits(modules, isFunc, size, ecc, m);
        var penalty = getPenaltyScore(modules, size);
        if (penalty < minPenalty) {
          minPenalty = penalty;
          bestMask = m;
        }
        applyMask(modules, isFunc, size, m); /* XOR undoes mask */
      }
    }

    applyMask(modules, isFunc, size, bestMask);
    drawFormatBits(modules, isFunc, size, ecc, bestMask);

    return {
      version: ver,
      size: size,
      ecc: eccKey in ECC ? eccKey : 'M',
      mask: bestMask,
      modules: modules
    };
  }

  function buildPathData(qr, margin) {
    var parts = [];
    var size = qr.size;
    var modules = qr.modules;
    for (var y = 0; y < size; y++) {
      var x = 0;
      while (x < size) {
        if (!modules[y][x]) {
          x++;
          continue;
        }
        var run = 1;
        while (x + run < size && modules[y][x + run]) run++;
        parts.push('M' + (x + margin) + ',' + (y + margin) + 'h' + run + 'v1h-' + run + 'z');
        x += run;
      }
    }
    return parts.join('');
  }

  function normalizeColor(val, fallback) {
    if (typeof val === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(val)) return val;
    return fallback;
  }

  function createSvgElement(text, opts) {
    opts = opts || {};
    var qr = encode(text, opts);
    var margin = typeof opts.margin === 'number' && opts.margin >= 0 ? (opts.margin | 0) : 4;
    var dim = qr.size + margin * 2;
    var light = normalizeColor(opts.light, '#ffffff');
    var dark = normalizeColor(opts.dark, '#000000');

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('xmlns', SVG_NS);
    svg.setAttribute('viewBox', '0 0 ' + dim + ' ' + dim);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', typeof opts.label === 'string' ? opts.label : 'QR code');

    var bg = document.createElementNS(SVG_NS, 'rect');
    bg.setAttribute('width', String(dim));
    bg.setAttribute('height', String(dim));
    bg.setAttribute('fill', light);
    svg.appendChild(bg);

    var path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', buildPathData(qr, margin));
    path.setAttribute('fill', dark);
    svg.appendChild(path);

    return svg;
  }

  function renderSvg(container, text, opts) {
    if (!container) return null;
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    var svg = createSvgElement(text, opts);
    container.appendChild(svg);
    return svg;
  }

  function escapeXmlAttr(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function toSvgString(text, opts) {
    opts = opts || {};
    var qr = encode(text, opts);
    var margin = typeof opts.margin === 'number' && opts.margin >= 0 ? (opts.margin | 0) : 4;
    var dim = qr.size + margin * 2;
    var light = normalizeColor(opts.light, '#ffffff');
    var dark = normalizeColor(opts.dark, '#000000');
    var label = escapeXmlAttr(typeof opts.label === 'string' ? opts.label : 'QR code');
    return '<svg xmlns="' + SVG_NS + '" viewBox="0 0 ' + dim + ' ' + dim +
      '" shape-rendering="crispEdges" role="img" aria-label="' + label + '">' +
      '<rect width="' + dim + '" height="' + dim + '" fill="' + light + '"/>' +
      '<path d="' + buildPathData(qr, margin) + '" fill="' + dark + '"/></svg>';
  }

  var api = {
    encode: encode,
    createSvgElement: createSvgElement,
    renderSvg: renderSvg,
    toSvgString: toSvgString,
    getMaxBytes: function (ver, eccKey) {
      var ecc = ECC[String(eccKey || 'M').toUpperCase()] || ECC.M;
      var countBits = ver <= 9 ? 8 : 16;
      return Math.floor((getNumDataCodewords(ver, ecc) * 8 - 4 - countBits) / 8);
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TVQR = api;
  }
})(typeof window !== 'undefined' ? window : this);
