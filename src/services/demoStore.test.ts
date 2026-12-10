import { describe, expect, it } from 'vitest';
import { DEMO_USERS, demoDb } from './demoStore';

describe('demoStore — Alur Inti Lokal', () => {
  it('memiliki 53 PTN BLU awal dan menghitung statistik rangkap jabatan', () => {
    expect(demoDb.ptnBlu).toHaveLength(53);
    const stats = demoDb.stats();
    expect(stats.summary.total_blu_master).toBe(53);
    expect(stats.people.some((p) => p.jumlah_blu >= 2)).toBe(true);
  });

  it('mencegah penonaktifan Admin Utama terakhir', () => {
    demoDb.currentUser = DEMO_USERS[0];
    expect(() =>
      demoDb.adminUsers({
        action: 'toggle_active',
        userId: 'demo-admin-utama',
        aktif: false,
      }),
    ).toThrow(/Admin Utama terakhir/i);
  });
});
