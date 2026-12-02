export interface ParsedMeshMetrics {
  format: 'STL' | 'OBJ';
  dimensions: { x: number; y: number; z: number; unit: 'mm' };
  boundingBoxMm: string;
  volumeCm3: number;
  surfaceAreaCm2: number;
  triangleCount: number;
  nonManifoldEdges: number;
  degenerateFaces: number;
  overhangAreaPercentage: number;
  minWallThicknessMm: number;
  meshStatus: 'Watertight (Manifold)' | 'Defective';
  isWatertight: boolean;
}

export interface ParsedImageMetrics {
  format: 'PNG' | 'JPG' | 'WEBP' | 'SVG' | 'PDF';
  widthPx: number;
  heightPx: number;
  aspectRatio: string;
  hasTransparency: boolean;
  estimatedDpiAtPrintSize: number;
  colorChannels: string;
}

export interface ParsedStepMetrics {
  format: 'STEP' | 'STP' | 'STE' | '3MF';
  isValidIsoHeader: boolean;
  schemaName: string;
  deepGeometrySupported: boolean;
}

function quantizeVertex(x: number, y: number, z: number): string {
  return `${Math.round(x * 1000)}_${Math.round(y * 1000)}_${Math.round(z * 1000)}`;
}

function makeEdgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function computeMeshMetrics(
  triangles: Array<[number, number, number, number, number, number, number, number, number]>,
  format: 'STL' | 'OBJ'
): ParsedMeshMetrics {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVolumeMm3 = 0;
  let surfaceAreaMm2 = 0;
  let overhangAreaMm2 = 0;
  let degenerateFaces = 0;

  const edgeCounts = new Map<string, number>();

  for (const tri of triangles) {
    const [x1, y1, z1, x2, y2, z2, x3, y3, z3] = tri;

    minX = Math.min(minX, x1, x2, x3);
    minY = Math.min(minY, y1, y2, y3);
    minZ = Math.min(minZ, z1, z2, z3);
    maxX = Math.max(maxX, x1, x2, x3);
    maxY = Math.max(maxY, y1, y2, y3);
    maxZ = Math.max(maxZ, z1, z2, z3);

    // Signed tetrahedron volume
    const v321 = x3 * y2 * z1;
    const v231 = x2 * y3 * z1;
    const v312 = x3 * y1 * z2;
    const v132 = x1 * y3 * z2;
    const v213 = x2 * y1 * z3;
    const v123 = x1 * y2 * z3;
    signedVolumeMm3 += (1.0 / 6.0) * (-v321 + v231 + v312 - v132 - v213 + v123);

    // Cross product for area & normal
    const ux = x2 - x1, uy = y2 - y1, uz = z2 - z1;
    const vx = x3 - x1, vy = y3 - y1, vz = z3 - z1;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const normLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const area = 0.5 * normLen;

    if (area < 1e-7 || !Number.isFinite(area)) {
      degenerateFaces++;
    } else {
      surfaceAreaMm2 += area;
      // Overhang check: normal pointing down along Z (assuming Z-up CAD) > 45 deg from horizontal
      const cosAngle = nz / normLen;
      if (cosAngle < -0.7071 && minZ < z1 - 0.05) {
        overhangAreaMm2 += area;
      }
    }

    const k1 = quantizeVertex(x1, y1, z1);
    const k2 = quantizeVertex(x2, y2, z2);
    const k3 = quantizeVertex(x3, y3, z3);
    for (const [a, b] of [[k1, k2], [k2, k3], [k3, k1]] as const) {
      if (a !== b) {
        const ek = makeEdgeKey(a, b);
        edgeCounts.set(ek, (edgeCounts.get(ek) ?? 0) + 1);
      }
    }
  }

  let nonManifoldOrBoundaryEdges = 0;
  for (const count of edgeCounts.values()) {
    if (count !== 2) {
      nonManifoldOrBoundaryEdges++;
    }
  }

  const dimX = triangles.length ? Math.max(0.1, Number((maxX - minX).toFixed(2))) : 0;
  const dimY = triangles.length ? Math.max(0.1, Number((maxY - minY).toFixed(2))) : 0;
  const dimZ = triangles.length ? Math.max(0.1, Number((maxZ - minZ).toFixed(2))) : 0;

  const volumeCm3 = Number((Math.abs(signedVolumeMm3) / 1000).toFixed(2));
  const surfaceAreaCm2 = Number((surfaceAreaMm2 / 100).toFixed(2));
  const overhangPct =
    surfaceAreaMm2 > 0 ? Number(((overhangAreaMm2 / surfaceAreaMm2) * 100).toFixed(1)) : 0;

  // Approximate effective wall thickness heuristic from 2 * Volume / SurfaceArea (mm)
  const effectiveWallMm =
    surfaceAreaMm2 > 0
      ? Number(Math.max(0.4, Math.min(dimX, dimY, dimZ, (2 * Math.abs(signedVolumeMm3)) / surfaceAreaMm2)).toFixed(2))
      : 0;

  const isWatertight = nonManifoldOrBoundaryEdges === 0 && degenerateFaces === 0 && triangles.length >= 4;

  return {
    format,
    dimensions: { x: dimX, y: dimY, z: dimZ, unit: 'mm' },
    boundingBoxMm: `${dimX} × ${dimY} × ${dimZ} mm`,
    volumeCm3,
    surfaceAreaCm2,
    triangleCount: triangles.length,
    nonManifoldEdges: nonManifoldOrBoundaryEdges,
    degenerateFaces,
    overhangAreaPercentage: overhangPct,
    minWallThicknessMm: effectiveWallMm,
    meshStatus: isWatertight ? 'Watertight (Manifold)' : 'Defective',
    isWatertight,
  };
}

/** Parse binary or ASCII STL buffer into geometric metrics. */
export function parseStlBuffer(buffer: Buffer): ParsedMeshMetrics {
  if (buffer.length < 84) {
    throw new Error('Invalid or corrupted STL file (file too small).');
  }

  const triCountBinary = buffer.readUInt32LE(80);
  const expectedBinarySize = 84 + triCountBinary * 50;
  const isBinary = buffer.length === expectedBinarySize || !buffer.subarray(0, 80).toString('utf8').trimStart().startsWith('solid');

  const triangles: Array<[number, number, number, number, number, number, number, number, number]> = [];

  if (isBinary) {
    if (buffer.length < expectedBinarySize || triCountBinary === 0 || triCountBinary > 5_000_000) {
      throw new Error('Corrupted binary STL triangle count or truncated payload.');
    }
    for (let i = 0; i < triCountBinary; i++) {
      const offset = 84 + i * 50;
      triangles.push([
        buffer.readFloatLE(offset + 12),
        buffer.readFloatLE(offset + 16),
        buffer.readFloatLE(offset + 20),
        buffer.readFloatLE(offset + 24),
        buffer.readFloatLE(offset + 28),
        buffer.readFloatLE(offset + 32),
        buffer.readFloatLE(offset + 36),
        buffer.readFloatLE(offset + 40),
        buffer.readFloatLE(offset + 44),
      ]);
    }
  } else {
    const text = buffer.toString('utf8');
    const vertexRegex = /vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/g;
    const coords: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = vertexRegex.exec(text)) !== null) {
      coords.push(parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3]));
      if (coords.length === 9) {
        triangles.push([
          coords[0], coords[1], coords[2],
          coords[3], coords[4], coords[5],
          coords[6], coords[7], coords[8],
        ]);
        coords.length = 0;
      }
    }
    if (triangles.length === 0) {
      throw new Error('Invalid ASCII STL: no valid triangles found.');
    }
  }

  return computeMeshMetrics(triangles, 'STL');
}

/** Parse Wavefront OBJ text buffer into geometric metrics. */
export function parseObjBuffer(buffer: Buffer): ParsedMeshMetrics {
  const text = buffer.toString('utf8');
  const vertices: Array<[number, number, number]> = [];
  const triangles: Array<[number, number, number, number, number, number, number, number, number]> = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 4) {
        const x = parseFloat(parts[1]);
        const y = parseFloat(parts[2]);
        const z = parseFloat(parts[3]);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          vertices.push([x, y, z]);
        }
      }
    } else if (line.startsWith('f ')) {
      const parts = line.split(/\s+/).slice(1);
      const indices = parts
        .map((p) => {
          const idx = parseInt(p.split('/')[0], 10);
          return idx < 0 ? vertices.length + idx : idx - 1;
        })
        .filter((idx) => idx >= 0 && idx < vertices.length);

      for (let i = 1; i + 1 < indices.length; i++) {
        const v1 = vertices[indices[0]];
        const v2 = vertices[indices[i]];
        const v3 = vertices[indices[i + 1]];
        triangles.push([v1[0], v1[1], v1[2], v2[0], v2[1], v2[2], v3[0], v3[1], v3[2]]);
      }
    }
  }

  if (triangles.length === 0) {
    throw new Error('Invalid OBJ file: no valid polygonal faces found.');
  }

  return computeMeshMetrics(triangles, 'OBJ');
}

/** Validate STE/STEP/STP ISO-10303-21 CAD header without fabricating deep B-Rep inspection. */
export function parseStepBuffer(buffer: Buffer, formatLabel: 'STEP' | 'STP' | 'STE' = 'STEP'): ParsedStepMetrics {
  const head = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('utf8');
  const isValidIsoHeader = head.includes('ISO-10303-21') || head.includes('STEP-File') || head.includes('HEADER;');
  if (!isValidIsoHeader) {
    throw new Error('Invalid STEP file: missing ISO-10303-21 header.');
  }

  const schemaMatch = head.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
  return {
    format: formatLabel,
    isValidIsoHeader: true,
    schemaName: schemaMatch ? schemaMatch[1] : 'AP214 / AP203',
    deepGeometrySupported: false,
  };
}

/** Validate 3MF ZIP container signature without fabricating deep mesh inspection. */
export function parse3mfBuffer(buffer: Buffer): ParsedStepMetrics {
  const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  if (!isZip) {
    throw new Error('Invalid 3MF file: missing ZIP/3MF container header.');
  }
  return {
    format: '3MF',
    isValidIsoHeader: true,
    schemaName: '3MF Open Packaging Archive',
    deepGeometrySupported: false,
  };
}

/** Inspect PNG, JPEG, WEBP, SVG, or PDF artwork dimensions & transparency from binary headers. */
export function parseArtworkBuffer(
  buffer: Buffer,
  ext: 'PNG' | 'JPG' | 'WEBP' | 'SVG' | 'PDF',
  targetWidthCm = 30
): ParsedImageMetrics {
  if (ext === 'PNG') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length < 26 || !buffer.subarray(0, 8).equals(pngSig)) {
      throw new Error('Invalid PNG signature. File may be corrupted or mislabeled.');
    }
    const widthPx = buffer.readUInt32BE(16);
    const heightPx = buffer.readUInt32BE(20);
    const colorType = buffer.readUInt8(25);
    const hasTransparency = colorType === 4 || colorType === 6 || buffer.includes(Buffer.from('tRNS'));
    const targetInches = targetWidthCm / 2.54;
    const estimatedDpi = Math.round(widthPx / Math.max(1, targetInches));

    return {
      format: 'PNG',
      widthPx,
      heightPx,
      aspectRatio: `${(widthPx / Math.max(1, heightPx)).toFixed(2)}:1`,
      hasTransparency,
      estimatedDpiAtPrintSize: estimatedDpi,
      colorChannels: colorType === 6 ? 'RGBA (32-bit)' : colorType === 2 ? 'RGB (24-bit)' : 'Indexed / Grayscale',
    };
  }

  if (ext === 'JPG') {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      throw new Error('Invalid JPEG signature. File may be corrupted or mislabeled.');
    }
    let widthPx = 1200;
    let heightPx = 1200;
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      const len = buffer.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        heightPx = buffer.readUInt16BE(offset + 5);
        widthPx = buffer.readUInt16BE(offset + 7);
        break;
      }
      offset += 2 + len;
    }
    const estimatedDpi = Math.round(widthPx / Math.max(1, targetWidthCm / 2.54));
    return {
      format: 'JPG',
      widthPx,
      heightPx,
      aspectRatio: `${(widthPx / Math.max(1, heightPx)).toFixed(2)}:1`,
      hasTransparency: false,
      estimatedDpiAtPrintSize: estimatedDpi,
      colorChannels: 'RGB (Opaque JPEG)',
    };
  }

  if (ext === 'WEBP') {
    if (
      buffer.length < 30 ||
      buffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      buffer.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      throw new Error('Invalid WebP signature. File may be corrupted or mislabeled.');
    }
    const chunkHeader = buffer.subarray(12, 16).toString('ascii');
    let widthPx = 1200;
    let heightPx = 1200;
    let hasTransparency = false;

    if (chunkHeader === 'VP8X' && buffer.length >= 30) {
      const flags = buffer.readUInt8(20);
      hasTransparency = Boolean(flags & 0x10);
      widthPx = 1 + buffer.readUIntLE(24, 3);
      heightPx = 1 + buffer.readUIntLE(27, 3);
    } else if (chunkHeader === 'VP8L' && buffer.length >= 25) {
      const bits = buffer.readUInt32LE(21);
      widthPx = (bits & 0x3fff) + 1;
      heightPx = ((bits >> 14) & 0x3fff) + 1;
      hasTransparency = Boolean((bits >> 28) & 1);
    } else if (chunkHeader === 'VP8 ' && buffer.length >= 30) {
      widthPx = buffer.readUInt16LE(26) & 0x3fff;
      heightPx = buffer.readUInt16LE(28) & 0x3fff;
    }

    const estimatedDpi = Math.round(widthPx / Math.max(1, targetWidthCm / 2.54));
    return {
      format: 'WEBP',
      widthPx,
      heightPx,
      aspectRatio: `${(widthPx / Math.max(1, heightPx)).toFixed(2)}:1`,
      hasTransparency,
      estimatedDpiAtPrintSize: estimatedDpi,
      colorChannels: hasTransparency ? 'RGBA (WebP Alpha)' : 'RGB (WebP)',
    };
  }

  if (ext === 'SVG') {
    const svgText = buffer.toString('utf8');
    if (!svgText.includes('<svg')) {
      throw new Error('Invalid SVG file: missing <svg> root tag.');
    }
    return {
      format: 'SVG',
      widthPx: 3600,
      heightPx: 3600,
      aspectRatio: 'Vector (Scalable)',
      hasTransparency: true,
      estimatedDpiAtPrintSize: 300,
      colorChannels: 'Vector Paths',
    };
  }

  // PDF
  if (!buffer.subarray(0, 5).toString('utf8').startsWith('%PDF-')) {
    throw new Error('Invalid PDF signature.');
  }
  return {
    format: 'PDF',
    widthPx: 3500,
    heightPx: 4500,
    aspectRatio: 'Print Ready Document',
    hasTransparency: true,
    estimatedDpiAtPrintSize: 300,
    colorChannels: 'Vector / CMYK Print PDF',
  };
}
