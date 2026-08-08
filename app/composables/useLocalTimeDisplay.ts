import {
  formatDay,
  formatLocalDay,
  formatLocalTime,
  formatUtcTime,
} from "~~/shared/utils/labels";

/** Local `6:23am` after mount; UTC placeholder on SSR to avoid hydration mismatch. */
export function useLocalTimeDisplay() {
  const ready = ref(false);

  onMounted(() => {
    ready.value = true;
  });

  function display(value: Date | string): string {
    return ready.value ? formatLocalTime(value) : formatUtcTime(value);
  }

  function displayDatetime(value: Date | string): string {
    return ready.value
      ? `${formatLocalDay(value)}, ${formatLocalTime(value)}`
      : `${formatDay(value)}, ${formatUtcTime(value)}`;
  }

  return { displayLocalTime: display, displayLocalDateTime: displayDatetime };
}
