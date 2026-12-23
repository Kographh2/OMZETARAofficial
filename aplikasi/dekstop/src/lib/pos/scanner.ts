export interface ScannerBuffer {
  feed(char: string): string | null;
  enter(): string | null;
  reset(): void;
  dispose(): void;
}

export function createScannerBuffer(minLength = 4, debounceMs = 60): ScannerBuffer {
  let buffer = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
  };

  const flush = (): string | null => {
    const code = buffer.trim();
    buffer = "";
    if (code.length >= minLength) return code;
    return null;
  };

  return {
    feed(char) {
      if (char.length === 0) return null;

      for (const ch of char) {
        if (ch === "\r" || ch === "\n") {
          const code = flush();
          if (code) return code;
          continue;
        }

        if (ch.length !== 1) continue;
        buffer += ch;
        clearTimer();
        timer = setTimeout(() => {
          flush();
        }, debounceMs);
      }

      return null;
    },
    enter() {
      clearTimer();
      return flush();
    },
    reset() {
      clearTimer();
      buffer = "";
    },
    dispose() {
      clearTimer();
      buffer = "";
    },
  };
}