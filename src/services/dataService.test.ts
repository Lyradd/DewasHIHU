import { describe, expect, it, vi } from 'vitest';
import { fetchAllPages } from './dataService';

describe('fetchAllPages', () => {
  it('mengambil seluruh halaman, termasuk halaman terakhir yang tidak penuh', async () => {
    const loadPage = vi.fn(async (page: number, pageSize: number) => {
      expect(pageSize).toBe(200);
      if (page === 1) {
        return { items: Array.from({ length: 200 }, (_, index) => index), total_count: 203 };
      }
      return { items: [200, 201, 202], total_count: 203 };
    });

    const result = await fetchAllPages(loadPage);

    expect(result).toHaveLength(203);
    expect(result[202]).toBe(202);
    expect(loadPage).toHaveBeenCalledTimes(2);
  });

  it('berhenti saat halaman kosong, misalnya jika data berubah saat ekspor', async () => {
    const loadPage = vi.fn(async (page: number) => ({
      items: page === 1 ? [1] : [],
      total_count: 2,
    }));

    await expect(fetchAllPages(loadPage)).resolves.toEqual([1]);
  });
});
