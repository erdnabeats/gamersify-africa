// Stands in for lib/storage: keeps uploads in Supabase Storage instead of on a disk.
const base = () => `${process.env.SUPABASE_URL}/storage/v1/object`;

const clean = (path: string) => path.replace(/^\/+/, '').replace(/\.\./g, '');
const encode = (path: string) => clean(path).split('/').map(encodeURIComponent).join('/');
// Backups hold account data, so they go in a bucket the public cannot read.
const bucket = (path: string) => (clean(path).startsWith('backups/') ? 'backups' : 'media');

function headers() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || JSON.parse(process.env.SUPABASE_SECRET_KEYS || '{}').default || '';
  return { apikey: key, Authorization: `Bearer ${key}` };
}

export const storage = {
  async write(files: Array<{ path: string; content: string; contentType?: string; encoding?: BufferEncoding }>) {
    return Promise.all(files.map(async file => {
      const response = await fetch(`${base()}/${bucket(file.path)}/${encode(file.path)}`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': file.contentType || 'application/octet-stream', 'x-upsert': 'true' },
        body: Buffer.from(file.content, file.encoding || 'utf8'),
      });
      if (!response.ok) console.error('[STORAGE]', response.status, await response.text());
      return response.ok;
    }));
  },

  async read(paths: string[]) {
    return Promise.all(paths.map(async path => {
      const response = await fetch(`${base()}/authenticated/${bucket(path)}/${encode(path)}`, { headers: headers() });
      return response.ok ? { path, content: await response.text() } : null;
    }));
  },

  // A picture, or null if it is not there.
  async bytes(path: string): Promise<Buffer | null> {
    const response = await fetch(`${base()}/authenticated/${bucket(path)}/${encode(path)}`, { headers: headers() });
    return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
  },

  async url(paths: string[]) {
    return paths.map(path => ({ url: `${base()}/public/${bucket(path)}/${encode(path)}` }));
  },
};
