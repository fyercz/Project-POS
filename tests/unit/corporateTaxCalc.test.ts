import { describe, it, expect } from 'vitest';
import { calculateCorporateTaxEstimate } from '../../src/utils/corporateTaxCalc';

describe('calculateCorporateTaxEstimate', () => {
  it('omzet kecil (penuh di bawah batas fasilitas) mendapat fasilitas Pasal 31E PENUH & eligible PPh Final UMKM', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 1_000_000_000,
      labaKotor: 300_000_000,
      bebanUsaha: 180_000_000,
    });

    expect(result.labaBersihKomersial).toBe(120_000_000);
    expect(result.labaNetoFiskal).toBe(120_000_000);
    expect(result.pkp).toBe(120_000_000);
    expect(result.eligibleFinalUmkm).toBe(true);

    // PPh Final UMKM = 0.5% x omzet
    expect(result.pphFinalUmkm.pphTerutang).toBe(5_000_000);

    // Fasilitas penuh: seluruh PKP dikenai 50% x 22% = 11%
    expect(result.pphNormalDenganFasilitas.pkpFasilitas).toBe(120_000_000);
    expect(result.pphNormalDenganFasilitas.pkpNonFasilitas).toBe(0);
    expect(result.pphNormalDenganFasilitas.pphTerutang).toBe(13_200_000); // 11% x 120jt

    // Tanpa fasilitas: 22% x PKP
    expect(result.pphNormalTanpaFasilitas.pphTerutang).toBe(26_400_000);
  });

  it('omzet di antara Rp4,8M dan Rp50M mendapat fasilitas Pasal 31E PROPORSIONAL', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 10_000_000_000, // 10 miliar
      labaKotor: 2_000_000_000,
      bebanUsaha: 1_000_000_000,
    });

    expect(result.pkp).toBe(1_000_000_000);
    expect(result.eligibleFinalUmkm).toBe(false);
    // Proporsi fasilitas = 4.8M / 10M = 0.48 -> pkpFasilitas = 480jt, nonFasilitas = 520jt
    expect(result.pphNormalDenganFasilitas.pkpFasilitas).toBe(480_000_000);
    expect(result.pphNormalDenganFasilitas.pkpNonFasilitas).toBe(520_000_000);
    const expectedPph = Math.round(480_000_000 * 0.11 + 520_000_000 * 0.22);
    expect(result.pphNormalDenganFasilitas.pphTerutang).toBe(expectedPph);
    expect(result.catatan.join(' ')).toMatch(/PPh Final UMKM.*tidak lagi berlaku/);
  });

  it('omzet di atas Rp50 miliar TIDAK mendapat fasilitas sama sekali (tarif normal penuh)', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 60_000_000_000,
      labaKotor: 8_000_000_000,
      bebanUsaha: 3_000_000_000,
    });

    expect(result.pphNormalDenganFasilitas.pkpFasilitas).toBe(0);
    expect(result.pphNormalDenganFasilitas.pkpNonFasilitas).toBe(result.pkp);
    expect(result.pphNormalDenganFasilitas.pphTerutang).toBe(result.pphNormalTanpaFasilitas.pphTerutang);
    expect(result.eligibleFinalUmkm).toBe(false);
  });

  it('rugi (beban usaha lebih besar dari laba kotor): PKP & PPh normal nol, tapi PPh Final UMKM tetap terutang dari omzet', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 500_000_000,
      labaKotor: 50_000_000,
      bebanUsaha: 80_000_000,
    });

    expect(result.labaBersihKomersial).toBe(-30_000_000);
    expect(result.pkp).toBe(0);
    expect(result.pphNormalDenganFasilitas.pphTerutang).toBe(0);
    expect(result.pphNormalTanpaFasilitas.pphTerutang).toBe(0);
    expect(result.pphFinalUmkm.pphTerutang).toBe(2_500_000); // 0.5% x 500jt, tetap jalan walau rugi
    expect(result.catatan.join(' ')).toMatch(/rugi/i);
  });

  it('PKP dibulatkan ke bawah ke ribuan penuh', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 1_000_000_000,
      labaKotor: 1_234_567,
      bebanUsaha: 0,
    });
    expect(result.labaNetoFiskal).toBe(1_234_567);
    expect(result.pkp).toBe(1_234_000);
  });

  it('koreksi fiskal positif & negatif memengaruhi laba neto fiskal dan PKP', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 1_000_000_000,
      labaKotor: 300_000_000,
      bebanUsaha: 180_000_000, // laba komersial = 120jt
      koreksiFiskalPositif: 10_000_000,
      koreksiFiskalNegatif: 5_000_000,
    });
    expect(result.labaBersihKomersial).toBe(120_000_000);
    expect(result.labaNetoFiskal).toBe(125_000_000); // 120jt + 10jt - 5jt
    expect(result.pkp).toBe(125_000_000);
  });

  it('tarif kustom (mis. perubahan regulasi di masa depan) dihormati', () => {
    const result = calculateCorporateTaxEstimate({
      omzetBruto: 1_000_000_000,
      labaKotor: 300_000_000,
      bebanUsaha: 180_000_000,
      tarifFinalUmkmPercent: 1,
      tarifNormalPercent: 25,
    });
    expect(result.pphFinalUmkm.pphTerutang).toBe(10_000_000); // 1% x 1 miliar
    expect(result.pphNormalDenganFasilitas.pphTerutang).toBe(Math.round(120_000_000 * 0.25 * 0.5));
  });

  it('omzet nol: PPh final nol & tidak dianggap eligible (tidak ada usaha berjalan), serta TIDAK memunculkan catatan "omzet melebihi batas" yang menyesatkan', () => {
    const result = calculateCorporateTaxEstimate({ omzetBruto: 0, labaKotor: 0, bebanUsaha: 0 });
    expect(result.pphFinalUmkm.pphTerutang).toBe(0);
    expect(result.eligibleFinalUmkm).toBe(false);
    expect(result.pkp).toBe(0);
    expect(result.catatan.join(' ')).not.toMatch(/Omzet melebihi/);
  });
});
