import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');

const ALLOWED = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const MAX_BYTES = 5 * 1024 * 1024;

// Check real file signatures so a renamed file can't pass as an image/PDF
function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.slice(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
}

export const hasFile = (file) => file && typeof file !== 'string' && file.size > 0;

async function store(buf, type, ...dirs) {
  const rel = path.join(...dirs, `${crypto.randomBytes(12).toString('hex')}.${ALLOWED[type]}`);
  const abs = path.join(UPLOAD_DIR, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);
  return rel.split(path.sep).join('/');
}

/** Saves an image (no PDF), e.g. a news cover. Returns e.g. "posts/ab12cd.jpg". */
export async function saveImage(file, folder) {
  if (!hasFile(file)) throw new Error('Please choose an image.');
  if (file.size > MAX_BYTES) throw new Error('Image is too large (max 5 MB).');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || type === 'application/pdf') throw new Error('Image must be a JPG, PNG or WEBP file.');
  return store(buf, type, folder);
}

export async function removeUpload(rel) {
  const abs = rel && resolveUpload(rel);
  if (abs) await fs.unlink(abs).catch(() => {});
}

/** Saves an uploaded payment slip. Returns a relative path like "slips/12/ab12cd.jpg". */
export async function saveSlip(file, userId) {
  if (!hasFile(file)) throw new Error('Please attach your payment slip.');
  if (file.size > MAX_BYTES) throw new Error('Slip is too large (max 5 MB).');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) throw new Error('Slip must be a JPG, PNG, WEBP image or a PDF.');
  return store(buf, type, 'slips', String(userId));
}


export function resolveUpload(rel) {
  const abs = path.resolve(UPLOAD_DIR, rel);
  if (!abs.startsWith(UPLOAD_DIR + path.sep)) return null; // block ../ tricks
  return abs;
}

export const MIME_BY_EXT = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

/* ---------------- Library ---------------- */

export const DOC_MAX_BYTES = 20 * 1024 * 1024;
const ZIP = (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04; // .docx/.xlsx/.pptx
const OLE = (b) => b.slice(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])); // .doc/.xls/.ppt
const DOC_TYPES = {
  pdf: (b) => b.slice(0, 5).toString() === '%PDF-',
  docx: ZIP, xlsx: ZIP, pptx: ZIP,
  doc: OLE, xls: OLE, ppt: OLE,
  jpg: (b) => sniff(b) === 'image/jpeg', jpeg: (b) => sniff(b) === 'image/jpeg', png: (b) => sniff(b) === 'image/png',
};
export const DOC_EXTS = Object.keys(DOC_TYPES);
export const DOC_MIME = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};

/** Saves a library document after checking the file really is what its extension says. */
export async function saveDocument(file) {
  if (!hasFile(file)) throw new Error('Choose a file to upload.');
  if (file.size > DOC_MAX_BYTES) throw new Error('File is too large (max 20 MB).');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!DOC_TYPES[ext]) throw new Error('Allowed files: PDF, Word, Excel, PowerPoint, JPG, PNG.');
  const buf = Buffer.from(await file.arrayBuffer());
  if (!DOC_TYPES[ext](buf)) throw new Error(`This file does not look like a real .${ext} file.`);
  const rel = path.join('library', `${crypto.randomBytes(12).toString('hex')}.${ext}`);
  const abs = path.join(UPLOAD_DIR, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);
  return { path: rel.split(path.sep).join('/'), ext, size: file.size, name: file.name.slice(0, 200) };
}

export const PHOTO_MAX_BYTES = 12 * 1024 * 1024;

/**
 * Saves an album photo as two JPEGs: a display copy (max 2000px) and a small thumbnail.
 * Turned the right way up from the camera's orientation tag; location (GPS) data is removed.
 */
export async function savePhoto(buf, folder = 'photos', full = 2000, thumbSize = 480) {
  if (buf.length > PHOTO_MAX_BYTES) throw new Error('Photo is too large (max 12 MB).');
  const type = sniff(buf);
  if (!type || type === 'application/pdf') throw new Error('Photos must be JPG, PNG or WEBP.');
  const sharp = (await import('sharp')).default;
  const base = crypto.randomBytes(12).toString('hex');
  const dir = path.join(UPLOAD_DIR, folder);
  await fs.mkdir(dir, { recursive: true });
  const big = await sharp(buf).rotate().resize(full, full, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const thumb = await sharp(buf).rotate().resize(thumbSize, thumbSize, { fit: 'cover' }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
  await fs.writeFile(path.join(dir, `${base}.jpg`), big.data);
  await fs.writeFile(path.join(dir, `${base}_t.jpg`), thumb);
  return { path: `${folder}/${base}.jpg`, thumb: `${folder}/${base}_t.jpg`, width: big.info.width, height: big.info.height };
}

/** Saves a receipt or bank statement (image or PDF) into the given folder. */
export async function saveProof(file, folder, label = 'File') {
  if (!hasFile(file)) throw new Error(`Attach the ${label.toLowerCase()}.`);
  if (file.size > MAX_BYTES) throw new Error(`${label} is too large (max 5 MB).`);
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) throw new Error(`${label} must be a JPG, PNG, WEBP image or a PDF.`);
  return store(buf, type, folder);
}

/** Saves the association logo as a PNG (keeps transparency), max 512px. */
export async function saveLogo(file) {
  if (!hasFile(file)) throw new Error('Choose a logo image.');
  if (file.size > MAX_BYTES) throw new Error('Logo is too large (max 5 MB).');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || type === 'application/pdf') throw new Error('Logo must be a PNG, JPG or WEBP image.');
  const sharp = (await import('sharp')).default;
  const png = await sharp(buf).rotate().resize(512, 512, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  const rel = path.join('branding', `logo-${crypto.randomBytes(6).toString('hex')}.png`);
  await fs.mkdir(path.join(UPLOAD_DIR, 'branding'), { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, rel), png);
  return rel.split(path.sep).join('/');
}
