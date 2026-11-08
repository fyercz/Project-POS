import '@testing-library/jest-dom/vitest';
// jsdom (lingkungan test ini) TIDAK mendukung IndexedDB secara native - polyfill murni
// JavaScript ini dibutuhkan agar src/utils/indexedDbService.ts (dan test-nya) bisa dijalankan
// di sini, bukan cuma di browser sungguhan.
import 'fake-indexeddb/auto';
