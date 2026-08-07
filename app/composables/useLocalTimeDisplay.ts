import { formatLocalTime, formatUtcTime } from "~~/shared/utils/labels";

/** Local `6:23am (IST)` after mount; UTC placeholder on SSR to avoid hydration mismatch. */
export function useLocalTimeDisplay() {
  const ready = ref(false);

  onMounted(() => {
    ready.value = true;
  });

  function display(value: Date | string): string {
    return ready.value ? formatLocalTime(value) : formatUtcTime(value);
  }

  return { displayLocalTime: display };
}
