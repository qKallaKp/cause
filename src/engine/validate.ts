const HOST = /^(https?:\/\/)?([a-z0-9а-яё-]+\.)+[a-zа-яё0-9-]{2,}(:\d+)?(\/\S*)?$/i;
const IPV4 = /^(https?:\/\/)?(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/\S*)?$/;

export const normalizeTarget = (raw: string): string => raw.trim();

/** Пустая строка допустима: это проверка интернета целиком. */
export function isValidTarget(raw: string): boolean {
  const v = normalizeTarget(raw);
  if (v === '') return true;
  if (/\s/.test(v)) return false;
  if (IPV4.test(v)) {
    return v.replace(/^https?:\/\//, '').split(/[/:]/)[0].split('.').every((p) => Number(p) <= 255);
  }
  return HOST.test(v);
}

/** Для показа в интерфейсе: без схемы и пути. */
export function displayHost(raw: string): string {
  return normalizeTarget(raw).replace(/^https?:\/\//i, '').split('/')[0];
}
