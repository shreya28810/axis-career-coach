import mammoth from 'mammoth';
import path from 'path';
import { extractText } from 'unpdf';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
]);

export const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateResumeFile(
  originalName: string,
  mimeType: string,
  size: number
): { ok: true; ext: '.pdf' | '.docx' } | { ok: false; error: string } {
  const ext = path.extname(originalName || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Unsupported file format. Please upload a PDF (.pdf) or Word (.docx) resume.',
    };
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      error: 'Invalid document MIME type. Please upload a valid PDF or DOCX file.',
    };
  }
  if (size <= 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }
  if (size > MAX_RESUME_BYTES) {
    return {
      ok: false,
      error: 'File is too large. Please keep resumes under 5 MB.',
    };
  }

  return { ok: true, ext: ext as '.pdf' | '.docx' };
}

export async function extractResumeText(
  buffer: Buffer,
  ext: '.pdf' | '.docx'
): Promise<string> {
  let rawText = '';

  if (ext === '.pdf') {
    const result = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    rawText = Array.isArray(result.text)
      ? result.text.join('\n')
      : String(result.text || '');
  } else {
    const result = await mammoth.extractRawText({ buffer });
    rawText = result.value || '';
  }

  const cleaned = rawText
    .replace(/\u0000/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleaned.length < 40) {
    throw new Error(
      'Very little readable text was found in this file. If this is a scanned image PDF, export a text-based PDF or DOCX instead.'
    );
  }

  // Keep extracted text within safe prompt limits
  return cleaned.slice(0, 14000);
}
