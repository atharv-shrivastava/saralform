import type { ContentScriptRequest, ScanResult } from '../shared/types';
import { fillCandidateFields } from './filler';
import { scanDocument, type SupportedElement } from './scanner';

declare global {
  interface Window {
    __formSaathiInjected?: boolean;
  }
}

let activeElementMap = new Map<string, SupportedElement>();
let latestScan: ScanResult | null = null;
let isFilling = false;
let lastKnownUrl = window.location.href;
let mutationDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function runScan(): ScanResult {
  const { scanResult, elementMap } = scanDocument(document);
  activeElementMap = elementMap;
  latestScan = scanResult;
  lastKnownUrl = window.location.href;
  return scanResult;
}

function nodeMayAffectForms(node: Node): boolean {
  if (!(node instanceof Element)) return false;
  if (
    node instanceof HTMLInputElement ||
    node instanceof HTMLSelectElement ||
    node instanceof HTMLTextAreaElement ||
    node instanceof HTMLFormElement ||
    node instanceof HTMLIFrameElement
  ) {
    return true;
  }
  return Boolean(node.querySelector('input, select, textarea, form, iframe'));
}

function notifyPageChanged(urlChanged: boolean): void {
  if (!latestScan) return;
  latestScan = {
    ...latestScan,
    stale: true,
    page: {
      ...latestScan.page,
      urlChanged,
    },
  };
  try {
    void chrome.runtime.sendMessage({
      type: 'FORMSAATHI_PAGE_CHANGED',
      urlChanged,
    });
  } catch {
    // Popup/background may not be listening; ignore safely.
  }
}

function setupDynamicObservers(): void {
  if (!document.body && !document.documentElement) return;
  const target = document.body ?? document.documentElement;

  const observer = new MutationObserver((mutations) => {
    if (isFilling || !latestScan) return;

    let relevant = false;
    for (const m of mutations) {
      if (m.type === 'childList') {
        for (const n of Array.from(m.addedNodes)) {
          if (nodeMayAffectForms(n)) {
            relevant = true;
            break;
          }
        }
        if (!relevant) {
          for (const n of Array.from(m.removedNodes)) {
            if (nodeMayAffectForms(n)) {
              relevant = true;
              break;
            }
          }
        }
      } else if (m.type === 'attributes' && m.target instanceof Element) {
        if (nodeMayAffectForms(m.target)) {
          relevant = true;
        }
      }
      if (relevant) break;
    }

    if (!relevant) return;

    if (mutationDebounceTimer !== null) {
      clearTimeout(mutationDebounceTimer);
    }
    mutationDebounceTimer = setTimeout(() => {
      mutationDebounceTimer = null;
      if (isFilling) return;
      const urlChanged = window.location.href !== lastKnownUrl;
      notifyPageChanged(urlChanged);
    }, 450);
  });

  observer.observe(target, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['disabled', 'readonly', 'hidden', 'aria-hidden', 'type', 'style'],
  });

  const handleRouteChange = (): void => {
    const urlChanged = window.location.href !== lastKnownUrl;
    if (urlChanged) {
      notifyPageChanged(true);
    }
  };

  window.addEventListener('popstate', handleRouteChange);
  window.addEventListener('hashchange', handleRouteChange);
}

if (!window.__formSaathiInjected) {
  window.__formSaathiInjected = true;
  setupDynamicObservers();

  chrome.runtime.onMessage.addListener(
    (
      message: ContentScriptRequest,
      _sender,
      sendResponse: (response: unknown) => void
    ) => {
      if (!message || typeof message.type !== 'string') return false;

      if (message.type === 'FORMSAATHI_SCAN_PAGE') {
        const result = runScan();
        sendResponse({ ok: true, scanResult: result });
        return false;
      }

      if (message.type === 'FORMSAATHI_GET_SCAN_STATE') {
        sendResponse({
          ok: true,
          scanResult: latestScan,
        });
        return false;
      }

      if (message.type === 'FORMSAATHI_FILL_FIELDS') {
        void fillCandidateFields(message.instructions, activeElementMap, {
          onFillingChange: (filling) => {
            isFilling = filling;
          },
        }).then((summary) => {
          sendResponse({ ok: true, summary });
        });
        return true;
      }

      return false;
    }
  );
}
