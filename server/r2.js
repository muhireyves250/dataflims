// Videos in Cloudflare R2. The bucket is private: every file is opened with a signed link that expires.
// In the database a stored video is written as "r2:<file name in the bucket>".
import { AwsClient } from 'aws4fetch';
import { config } from './config.js';

const PREFIX = 'r2:';
export const PART_SIZE = 16 * 1024 * 1024;
const HOUR = 3600;

const { accountId, accessKeyId, secretAccessKey, bucket, endpoint } = config.r2;
export const r2Ready = Boolean((accountId || endpoint) && accessKeyId && secretAccessKey && bucket);
const base = `${endpoint || `https://${accountId}.r2.cloudflarestorage.com`}/${bucket}`;
const client = r2Ready ? new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto', retries: 4 }) : null;

export const isStored = (link) => String(link ?? '').startsWith(PREFIX);
export const storedLink = (key) => PREFIX + key;
const keyOf = (link) => link.slice(PREFIX.length);

function address(key, query = {}) {
  const url = new URL(`${base}/${key.split('/').map(encodeURIComponent).join('/')}`);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return url;
}

// A link that works without the keys, for a limited time.
async function signed(key, { method = 'GET', query = {}, expires = HOUR, datetime } = {}) {
  const url = address(key, { ...query, 'X-Amz-Expires': String(expires) });
  return (await client.sign(url, { method, aws: { signQuery: true, datetime } })).url;
}

async function request(key, method, query, body) {
  const res = await client.fetch(address(key, query), { method, body, ...(body && { headers: { 'Content-Type': 'application/xml' } }) });
  const text = await res.text();
  // Finishing an upload can answer 200 and still carry an error inside.
  if ((!res.ok && !(method === 'DELETE' && res.status === 404)) || /<Error>/.test(text)) {
    const code = text.match(/<Code>([^<]+)/)?.[1] || res.status;
    throw Object.assign(new Error(`R2 refused the request (${code})`), { code });
  }
  return text;
}

// For watching. Signed as of the start of the hour, so the link stays the same while someone watches
// and the browser can reuse what it already loaded. It works for 7 to 8 hours.
export async function viewUrl(link) {
  if (!r2Ready) return '';
  const hour = new Date(Math.floor(Date.now() / (HOUR * 1000)) * HOUR * 1000).toISOString().replace(/[:-]|\.\d{3}/g, '');
  return signed(keyOf(link), { expires: 8 * HOUR, datetime: hour });
}

export async function fileUrl(link, fileName) {
  if (!r2Ready) return '';
  const name = fileName.normalize('NFKD').replace(/[^\w .()-]/g, '').trim() || 'movie';
  return signed(keyOf(link), { expires: 6 * HOUR, query: { 'response-content-disposition': `attachment; filename="${name}.mp4"` } });
}

export const readUrl = (key) => signed(key, { expires: 24 * HOUR });
export const partUrl = (key, uploadId, partNumber) => signed(key, { method: 'PUT', query: { partNumber, uploadId }, expires: 6 * HOUR });

export async function startUpload(key, type = 'application/octet-stream') {
  const res = await client.fetch(address(key, { uploads: '' }), { method: 'POST', headers: { 'Content-Type': type } });
  const text = await res.text();
  const id = text.match(/<UploadId>([^<]+)/)?.[1];
  if (!res.ok || !id) throw new Error(`R2 refused the upload (${text.match(/<Code>([^<]+)/)?.[1] || res.status})`);
  return id;
}

// The pieces that have already arrived: [{ number, etag, size }].
export async function uploadedParts(key, uploadId) {
  const parts = [];
  let marker = '';
  do {
    const text = await request(key, 'GET', { uploadId, ...(marker && { 'part-number-marker': marker }) });
    for (const [, part] of text.matchAll(/<Part>([\s\S]*?)<\/Part>/g)) {
      const read = (tag) => part.match(new RegExp(`<${tag}>([^<]*)`))?.[1] ?? '';
      parts.push({ number: Number(read('PartNumber')), etag: read('ETag').replaceAll('&quot;', '"').replaceAll('&#34;', '"'), size: Number(read('Size')) });
    }
    marker = /<IsTruncated>true/.test(text) ? text.match(/<NextPartNumberMarker>(\d+)/)?.[1] : '';
  } while (marker);
  return parts;
}

export async function finishUpload(key, uploadId, parts) {
  const list = [...parts].sort((a, b) => a.number - b.number).map((p) => `<Part><PartNumber>${p.number}</PartNumber><ETag>${p.etag}</ETag></Part>`).join('');
  await request(key, 'POST', { uploadId }, `<CompleteMultipartUpload>${list}</CompleteMultipartUpload>`);
}

export const cancelUpload = (key, uploadId) => request(key, 'DELETE', { uploadId });
export const deleteFile = (key) => request(key, 'DELETE');

// Clears away videos nobody links to any more. A failure only leaves an unused file, so it must not stop the caller.
export async function deleteStored(links) {
  if (!r2Ready) return;
  for (const link of new Set(links.filter(isStored))) {
    await deleteFile(keyOf(link)).catch((err) => console.warn(`Could not delete ${link}:`, err.message));
  }
}

export const videoLinks = (row) => [row?.embed_link, row?.quality_links?.hd, row?.quality_links?.low].filter(isStored);
