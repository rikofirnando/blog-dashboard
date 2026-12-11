export class PracticeError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, string[]> | null = null,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

export const unauthorized = () => new PracticeError(401, "UNAUTHORIZED", "Masuk dengan akun latihan yang aktif.");
export const missing = () => new PracticeError(404, "NOT_FOUND", "Data latihan tidak ditemukan.");
export const limitReached = () => new PracticeError(409, "LIMIT_REACHED", "Kuota workspace latihan tercapai.");
export const insufficientStock = () => new PracticeError(409, "OUT_OF_STOCK", "Stok produk tidak mencukupi.");
