import { create } from 'zustand';
import {
  BT_PRINTER_STORAGE_KEY,
  disconnectThermalPrinter,
  isWebBluetoothSupported,
  pairThermalPrinter,
  printEscPosReceipt,
  tryAutoReconnectPrinter,
  type ReceiptBuilder,
} from '@/utils/bluetooth.printer';

export type PrinterStatus = 'belum_terhubung' | 'menyambung' | 'terhubung' | 'error';

interface PrinterState {
  status: PrinterStatus;
  deviceName: string | null;
  errorMessage: string | null;
  supported: boolean;
  setStatus: (
    status: PrinterStatus,
    deviceName?: string | null,
    errorMessage?: string | null
  ) => void;
  connect: () => Promise<boolean>;
  autoReconnect: () => Promise<boolean>;
  disconnect: () => Promise<void>;
  printReceipt: (builder: ReceiptBuilder) => Promise<void>;
  reconnectStub: () => void;
}

export const usePrinterStore = create<PrinterState>((set, get) => ({
  status: 'belum_terhubung',
  deviceName:
    typeof localStorage !== 'undefined'
      ? localStorage.getItem(BT_PRINTER_STORAGE_KEY)
      : null,
  errorMessage: null,
  supported: isWebBluetoothSupported(),

  setStatus: (status, deviceName, errorMessage = null) =>
    set((state) => ({
      status,
      deviceName: deviceName !== undefined ? deviceName : state.deviceName,
      errorMessage,
    })),

  connect: async () => {
    set({ status: 'menyambung', errorMessage: null });
    try {
      const info = await pairThermalPrinter(() => {
        set({
          status: 'belum_terhubung',
          errorMessage: 'Koneksi printer terputus.',
        });
      });
      set({
        status: 'terhubung',
        deviceName: info.deviceName,
        errorMessage: null,
      });
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyambungkan printer.';
      set({ status: 'error', errorMessage: msg });
      return false;
    }
  },

  autoReconnect: async () => {
    set({ status: 'menyambung', errorMessage: null });
    try {
      const info = await tryAutoReconnectPrinter(() => {
        set({
          status: 'belum_terhubung',
          errorMessage: 'Koneksi printer terputus.',
        });
      });
      if (!info) {
        set({ status: 'belum_terhubung' });
        return false;
      }
      set({
        status: 'terhubung',
        deviceName: info.deviceName,
        errorMessage: null,
      });
      return true;
    } catch {
      set({ status: 'belum_terhubung' });
      return false;
    }
  },

  disconnect: async () => {
    await disconnectThermalPrinter();
    set({ status: 'belum_terhubung', errorMessage: null });
  },

  printReceipt: async (builder) => {
    await printEscPosReceipt(builder, () => {
      set({
        status: 'belum_terhubung',
        errorMessage: 'Koneksi printer terputus saat mencetak.',
      });
    });
  },

  reconnectStub: () => {
    void get().connect();
  },
}));
