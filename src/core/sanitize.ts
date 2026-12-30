// Security utilities: rich-text sanitization (allow-list), magic-byte file inspection,
// URL scheme validation, and redacted structured logging (no draft content, tokens, or full emails).

const ALLOWED_HTML_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'code',
  'pre',
  'sup',
  'sub',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);

export function sanitizeRichText(input: string): string {
  if (!input) return '';
  // Remove script/style blocks entirely before stripping disallowed tags.
  let out = input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '');

  out = out.replace(/<\/?([a-zA-Z0-9-]+)(\s[^>]*)?>/g, (_match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) return '';
    return _match.startsWith('</') ? `</${tag}>` : `<${tag}>`;
  });
  return out;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ALLOWED_MIME_TYPES = new Set<string>([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/zip',
  'text/csv',
  'text/plain',
]);

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

export interface MagicCheckResult {
  ok: boolean;
  detectedType: string;
  reason?: string;
}

// Inspects leading bytes (magic bytes), never trusting file extensions.
export function inspectFileMagicBytes(bytes: Uint8Array, declaredMime: string): MagicCheckResult {
  if (bytes.length === 0) {
    return { ok: false, detectedType: 'EMPTY', reason: 'File is empty.' };
  }

  const b0 = bytes[0] ?? 0;
  const b1 = bytes[1] ?? 0;
  const b2 = bytes[2] ?? 0;
  const b3 = bytes[3] ?? 0;

  // Reject executable signatures immediately
  // MZ (Windows PE / EXE / DLL)
  if (b0 === 0x4d && b1 === 0x5a) {
    return { ok: false, detectedType: 'EXECUTABLE_PE', reason: 'Executable binaries (PE/MZ) are blocked.' };
  }
  // ELF (Linux binary)
  if (b0 === 0x7f && b1 === 0x45 && b2 === 0x4c && b3 === 0x46) {
    return { ok: false, detectedType: 'EXECUTABLE_ELF', reason: 'Executable binaries (ELF) are blocked.' };
  }
  // Mach-O
  if (
    (b0 === 0xfe && b1 === 0xed && b2 === 0xfa && (b3 === 0xce || b3 === 0xcf)) ||
    (b0 === 0xcf && b1 === 0xfa && b2 === 0xed && b3 === 0xfe)
  ) {
    return { ok: false, detectedType: 'EXECUTABLE_MACHO', reason: 'Executable binaries (Mach-O) are blocked.' };
  }
  // Shebang script (#!)
  if (b0 === 0x23 && b1 === 0x21) {
    return { ok: false, detectedType: 'SCRIPT_SHEBANG', reason: 'Executable shell scripts are blocked.' };
  }

  if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
    return { ok: false, detectedType: 'DISALLOWED_MIME', reason: `MIME type ${declaredMime} is not allow-listed.` };
  }

  // PDF: %PDF
  if (declaredMime === 'application/pdf') {
    const isPdf = b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46;
    return isPdf
      ? { ok: true, detectedType: 'PDF' }
      : { ok: false, detectedType: 'MISMATCH', reason: 'File header does not match PDF signature.' };
  }

  // PNG: 89 50 4E 47
  if (declaredMime === 'image/png') {
    const isPng = b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47;
    return isPng
      ? { ok: true, detectedType: 'PNG' }
      : { ok: false, detectedType: 'MISMATCH', reason: 'File header does not match PNG signature.' };
  }

  // JPEG: FF D8 FF
  if (declaredMime === 'image/jpeg') {
    const isJpeg = b0 === 0xff && b1 === 0xd8 && b2 === 0xff;
    return isJpeg
      ? { ok: true, detectedType: 'JPEG' }
      : { ok: false, detectedType: 'MISMATCH', reason: 'File header does not match JPEG signature.' };
  }

  // ZIP & Office OpenXML (DOCX/PPTX/XLSX): PK 03 04
  if (
    declaredMime === 'application/zip' ||
    declaredMime.includes('openxmlformats-officedocument')
  ) {
    const isZip = b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05) && (b3 === 0x04 || b3 === 0x06);
    return isZip
      ? { ok: true, detectedType: 'ZIP_CONTAINER' }
      : { ok: false, detectedType: 'MISMATCH', reason: 'File header does not match ZIP/Office signature.' };
  }

  // WebP: RIFF....WEBP
  if (declaredMime === 'image/webp') {
    const isRiff = b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46;
    return isRiff
      ? { ok: true, detectedType: 'WEBP' }
      : { ok: false, detectedType: 'MISMATCH', reason: 'File header does not match WebP signature.' };
  }

  // Text / CSV: reject binary NUL bytes
  const sampleLen = Math.min(bytes.length, 512);
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0x00) {
      return { ok: false, detectedType: 'BINARY_DISGUISED', reason: 'Binary content detected inside text/CSV upload.' };
    }
  }
  return { ok: true, detectedType: 'TEXT' };
}

const REDACTED_KEYS = new Set([
  'content',
  'contentjson',
  'draftcontent',
  'password',
  'token',
  'accesstoken',
  'authorization',
  'email',
  'actoremail',
  'secret',
]);

export function redactEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '[redacted]';
  return `${local.slice(0, 1)}***@${domain}`;
}

export function sanitizeLogPayload(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const lower = key.toLowerCase();
    if (REDACTED_KEYS.has(lower)) {
      if (lower.includes('email') && typeof value === 'string') {
        clean[key] = redactEmail(value);
      } else {
        clean[key] = '[REDACTED]';
      }
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeLogPayload(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export interface StructuredLogger {
  info(event: string, data?: Record<string, unknown>): void;
  warn(event: string, data?: Record<string, unknown>): void;
  error(event: string, data?: Record<string, unknown>): void;
}

export function createStructuredLogger(sink: (line: string) => void = (l) => console.log(l)): StructuredLogger {
  const emit = (level: 'INFO' | 'WARN' | 'ERROR', event: string, data: Record<string, unknown> = {}) => {
    const payload = {
      level,
      event,
      at: new Date().toISOString(),
      ...sanitizeLogPayload(data),
    };
    sink(JSON.stringify(payload));
  };
  return {
    info: (event, data) => emit('INFO', event, data),
    warn: (event, data) => emit('WARN', event, data),
    error: (event, data) => emit('ERROR', event, data),
  };
}
