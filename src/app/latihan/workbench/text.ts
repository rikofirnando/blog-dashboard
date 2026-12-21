import { useLab } from "../client";

export function useConsoleText() {
  const { t } = useLab();
  return (label: string) => {
    const [id,en] = label.split("|");
    return t(id,en ?? id);
  };
}
