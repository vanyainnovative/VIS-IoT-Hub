import { Platform, Share } from 'react-native';

// The project's TypeScript config has no DOM types, so describe only what is used here.
interface BrowserGlobals {
  navigator: { clipboard?: { writeText: (text: string) => Promise<void> } };
  document: {
    createElement: (tag: 'a') => {
      href: string; download: string; target: string; rel: string; click: () => void; remove: () => void;
    };
    body: { appendChild: (node: unknown) => void };
  };
  Blob: new (parts: string[], options: { type: string }) => unknown;
  URL: { createObjectURL: (blob: unknown) => string; revokeObjectURL: (url: string) => void };
}

const browser = globalThis as unknown as BrowserGlobals;
const LINK_LIFETIME_MS = 60 * 1000;

export const canUseJsonLinks = Platform.OS === 'web';

export const copyOrShareText = async (text: string): Promise<void> => {
  if (Platform.OS !== 'web') {
    await Share.share({ message: text });
    return;
  }
  if (!browser.navigator.clipboard) {
    throw new Error('Clipboard is unavailable');
  }
  await browser.navigator.clipboard.writeText(text);
};

const followJsonLink = (json: string, downloadName?: string): void => {
  const url = browser.URL.createObjectURL(
    new browser.Blob([json], { type: 'application/json;charset=utf-8' })
  );
  const link = browser.document.createElement('a');
  link.href = url;
  if (downloadName) {
    link.download = downloadName;
  } else {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  browser.document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => browser.URL.revokeObjectURL(url), LINK_LIFETIME_MS);
};

export const openJson = (json: string): void => followJsonLink(json);

export const downloadJson = (json: string, fileName: string): void => followJsonLink(json, fileName);
