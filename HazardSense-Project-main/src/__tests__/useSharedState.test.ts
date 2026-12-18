import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSharedState } from '../hooks/useSharedState';

/** A pretend /api/store server kept in memory. */
function fakeServer(initial: Record<string, unknown> = {}) {
  const data = new Map<string, { version: number; value: unknown }>(
    Object.entries(initial).map(([k, v]) => [k, { version: 1, value: v }])
  );
  const puts: { name: string; value: unknown }[] = [];
  let online = true;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (!online) throw new TypeError('Failed to fetch');
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (url === '/api/store') {
      return json({ versions: Object.fromEntries([...data].map(([k, v]) => [k, v.version])) });
    }
    const name = url.replace('/api/store/', '');
    if (init?.method === 'PUT') {
      const { value } = JSON.parse(String(init.body));
      // like the real server: pictures (data URLs) are stored apart and replaced by links
      const text = JSON.stringify(value);
      const stored = JSON.parse(text.replace(/"data:image\/[^"]+"/g, '"/api/images/abc"'));
      const version = (data.get(name)?.version ?? 0) + 1;
      data.set(name, { version, value: stored });
      puts.push({ name, value });
      return json(text === JSON.stringify(stored) ? { name, version } : { name, version, value: stored });
    }
    const found = data.get(name);
    return found ? json({ name, ...found }) : json({ detail: 'missing' }, 404);
  });
  return {
    fetchMock,
    puts,
    data,
    setOnline: (v: boolean) => (online = v),
    /** Another browser saving a new value. */
    remoteSave: (name: string, value: unknown) =>
      data.set(name, { version: (data.get(name)?.version ?? 0) + 1, value }),
  };
}

describe('useSharedState', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('fills an empty database from this browser', async () => {
    const srv = fakeServer();
    vi.stubGlobal('fetch', srv.fetchMock);
    renderHook(() => useSharedState('k_items', 'items', ['a']));
    await waitFor(() => expect(srv.data.get('items')?.value).toEqual(['a']));
  });

  it('loads the database copy instead of the local one', async () => {
    localStorage.setItem('k_items', JSON.stringify(['old local']));
    const srv = fakeServer({ items: ['from db'] });
    vi.stubGlobal('fetch', srv.fetchMock);
    const { result } = renderHook(() => useSharedState('k_items', 'items', [] as string[]));
    await waitFor(() => expect(result.current[0]).toEqual(['from db']));
    expect(srv.puts).toHaveLength(0); // loading must not write it back
  });

  it('saves local edits and picks up edits from other browsers', async () => {
    const srv = fakeServer({ items: ['x'] });
    vi.stubGlobal('fetch', srv.fetchMock);
    const { result } = renderHook(() => useSharedState('k_items', 'items', [] as string[]));
    await waitFor(() => expect(result.current[0]).toEqual(['x']));

    act(() => result.current[1](['x', 'mine']));
    await waitFor(() => expect(srv.data.get('items')?.value).toEqual(['x', 'mine']));

    srv.remoteSave('items', ['theirs']);
    await waitFor(() => expect(result.current[0]).toEqual(['theirs']), { timeout: 4000 });
  });

  it('switches to picture links after the server stores a picture', async () => {
    const srv = fakeServer({ items: [] });
    vi.stubGlobal('fetch', srv.fetchMock);
    const { result } = renderHook(() =>
      useSharedState('k_items', 'items', [] as { id: string; snapshotUrl: string }[])
    );
    await waitFor(() => expect(srv.fetchMock).toHaveBeenCalledWith('/api/store/items', expect.anything()));

    act(() => result.current[1]([{ id: 'A1', snapshotUrl: 'data:image/jpeg;base64,AAAA' }]));
    await waitFor(() => expect(result.current[0][0].snapshotUrl).toBe('/api/images/abc'));
    expect(JSON.parse(localStorage.getItem('k_items')!)[0].snapshotUrl).toBe('/api/images/abc');
    const putsAfter = srv.puts.length;
    await new Promise((r) => setTimeout(r, 600));
    expect(srv.puts.length).toBe(putsAfter); // adopting the links must not save again
  });

  it('keeps working offline and saves once the server is back', async () => {
    const srv = fakeServer({ items: ['x'] });
    srv.setOnline(false);
    vi.stubGlobal('fetch', srv.fetchMock);
    const { result } = renderHook(() => useSharedState('k_items', 'items', ['local'] as string[]));
    act(() => result.current[1](['edited offline']));
    expect(JSON.parse(localStorage.getItem('k_items')!)).toEqual(['edited offline']);

    srv.setOnline(true);
    await waitFor(() => expect(srv.data.get('items')?.value).toEqual(['edited offline']), { timeout: 4000 });
    expect(result.current[0]).toEqual(['edited offline']);
  });
});
