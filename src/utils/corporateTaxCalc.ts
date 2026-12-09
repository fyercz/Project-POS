/**
 * Estimasi PPh Badan (SPT Tahunan 1771) untuk badan usaha CV berskala kecil (mis. Pertashop).
 *
 * PENTING - BATASAN: ini kalkulator ESTIMASI untuk bahan referensi/pembukuan internal, BUKAN
 * formulir resmi DJP/e-SPT. Koreksi fiskal riil (penyusutan fiskal, kompensasi kerugian tahun
 * sebelumnya, biaya yang tidak boleh dikurangkan menurut UU PPh Pasal 9, dll.) jauh lebih rinci
 * daripada yang dimodelkan di sini. Selalu verifikasi ke konsultan pajak/akuntan sebelum
 * pelaporan resmi, dan pastikan tarif & ambang batas di bawah masih berlaku pada tahun pajak
 * terkait (peraturan dapat berubah).
 *
 * Dua skema yang dihitung berdampingan supaya pengguna bisa membandingkan:
 *  1. PPh Final UMKM (PP 23 Tahun 2018) - tarif final atas PEREDARAN BRUTO (omzet), tanpa
 *     memandang untung/rugi. Berlaku untuk WP badan dengan omzet s.d. Rp4,8 miliar/tahun, dan
 *     ada batas lama pemakaian skema ini per UU (bukan selamanya) - cek status kelayakan ke
 *     konsultan pajak.
 *  2. PPh Badan tarif normal dengan fasilitas pengurangan tarif Pasal 31E UU PPh (jika omzet
 *     s.d. Rp50 miliar: bagian PKP yang sebanding dengan omzet s.d. Rp4,8 miliar mendapat
 *     potongan 50% dari tarif normal).
 */

export interface CorporateTaxInput {
  /** Peredaran usaha bruto (omzet) setahun. */
  omzetBruto: number;
  /** Laba kotor (omzet dikurangi harga pokok penjualan / HPP BBM). */
  labaKotor: number;
  /** Total beban usaha/operasional (gaji, utilitas, losses, dll - GAIN_MINYAK sudah dihitung sbg pengurang beban). */
  bebanUsaha: number;
  /** Koreksi fiskal positif (menambah laba kena pajak) - mis. beban yang tidak boleh dikurangkan. Default 0. */
  koreksiFiskalPositif?: number;
  /** Koreksi fiskal negatif (mengurangi laba kena pajak) - mis. penghasilan yang bukan objek pajak. Default 0. */
  koreksiFiskalNegatif?: number;
  /** Tarif PPh Final UMKM (PP 23/2018), dalam persen. Default 0.5. */
  tarifFinalUmkmPercent?: number;
  /** Tarif PPh Badan normal, dalam persen. Default 22 (tarif umum Pasal 17 ayat 2b UU PPh). */
  tarifNormalPercent?: number;
  /** Ambang batas omzet untuk kelayakan PPh Final UMKM & porsi fasilitas penuh Pasal 31E. Default Rp4,8 miliar. */
  batasOmzetFasilitasPenuh?: number;
  /** Ambang batas atas omzet untuk fasilitas Pasal 31E (di atas ini tidak dapat fasilitas sama sekali). Default Rp50 miliar. */
  batasAtasFasilitasPasal31E?: number;
}

export interface CorporateTaxEstimate {
  labaBersihKomersial: number;
  labaNetoFiskal: number;
  /** Penghasilan Kena Pajak - dibulatkan ke bawah ke ribuan penuh, minimal 0 (rugi fiskal tidak dimodelkan sbg kompensasi di sini). */
  pkp: number;
  eligibleFinalUmkm: boolean;
  pphFinalUmkm: {
    tarifPercent: number;
    dasarPengenaan: number;
    pphTerutang: number;
  };
  pphNormalDenganFasilitas: {
    pkpFasilitas: number;
    pkpNonFasilitas: number;
    pphTerutang: number;
  };
  pphNormalTanpaFasilitas: {
    pphTerutang: number;
  };
  catatan: string[];
}

export function calculateCorporateTaxEstimate(input: CorporateTaxInput): CorporateTaxEstimate {
  const {
    omzetBruto,
    labaKotor,
    bebanUsaha,
    koreksiFiskalPositif = 0,
    koreksiFiskalNegatif = 0,
    tarifFinalUmkmPercent = 0.5,
    tarifNormalPercent = 22,
    batasOmzetFasilitasPenuh = 4_800_000_000,
    batasAtasFasilitasPasal31E = 50_000_000_000,
  } = input;

  const labaBersihKomersial = labaKotor - bebanUsaha;
  const labaNetoFiskal = labaBersihKomersial + koreksiFiskalPositif - koreksiFiskalNegatif;

  // PKP dibulatkan ke bawah ke ribuan penuh sesuai ketentuan SPT Tahunan 1771, dan tidak boleh negatif.
  const pkp = Math.max(0, Math.floor(labaNetoFiskal / 1000) * 1000);

  const eligibleFinalUmkm = omzetBruto > 0 && omzetBruto <= batasOmzetFasilitasPenuh;
  const pphFinalUmkm = {
    tarifPercent: tarifFinalUmkmPercent,
    dasarPengenaan: omzetBruto,
    pphTerutang: Math.max(0, Math.round(omzetBruto * (tarifFinalUmkmPercent / 100))),
  };

  let pkpFasilitas: number;
  let pkpNonFasilitas: number;
  if (omzetBruto <= batasOmzetFasilitasPenuh) {
    pkpFasilitas = pkp;
    pkpNonFasilitas = 0;
  } else if (omzetBruto <= batasAtasFasilitasPasal31E) {
    pkpFasilitas = Math.round(pkp * (batasOmzetFasilitasPenuh / omzetBruto));
    pkpNonFasilitas = pkp - pkpFasilitas;
  } else {
    pkpFasilitas = 0;
    pkpNonFasilitas = pkp;
  }

  const tarifNormalFraction = tarifNormalPercent / 100;
  const pphNormalDenganFasilitas = {
    pkpFasilitas,
    pkpNonFasilitas,
    pphTerutang: Math.round(pkpFasilitas * tarifNormalFraction * 0.5 + pkpNonFasilitas * tarifNormalFraction),
  };

  const pphNormalTanpaFasilitas = {
    pphTerutang: Math.round(pkp * tarifNormalFraction),
  };

  const catatan: string[] = [];
  if (!eligibleFinalUmkm && omzetBruto > batasOmzetFasilitasPenuh) {
    catatan.push(
      `Omzet melebihi Rp${batasOmzetFasilitasPenuh.toLocaleString('id-ID')}, sehingga skema PPh Final UMKM (PP 23/2018) tidak lagi berlaku - gunakan skema normal.`
    );
  }
  if (labaNetoFiskal < 0) {
    catatan.push(
      'Laba neto fiskal negatif (rugi). PPh Final UMKM tetap terutang karena dihitung dari omzet bruto, bukan laba. Kerugian fiskal berpotensi bisa dikompensasikan ke tahun pajak berikutnya (tidak dihitung otomatis di sini - konsultasikan ke akuntan/konsultan pajak).'
    );
  }

  return {
    labaBersihKomersial,
    labaNetoFiskal,
    pkp,
    eligibleFinalUmkm,
    pphFinalUmkm,
    pphNormalDenganFasilitas,
    pphNormalTanpaFasilitas,
    catatan,
  };
}
