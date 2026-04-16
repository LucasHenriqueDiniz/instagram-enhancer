(() => {
  const win = window as Window & {
    __IG_ENHANCER_VIS_PATCH_INSTALLED__?: boolean;
    __IG_ENHANCER_NO_PAUSE__?: boolean;
  };

  if (win.__IG_ENHANCER_VIS_PATCH_INSTALLED__) return;
  win.__IG_ENHANCER_VIS_PATCH_INSTALLED__ = true;
  win.__IG_ENHANCER_NO_PAUSE__ = true;

  const hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, "hidden");
  const visibilityDesc = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
  const nativeHasFocus = Document.prototype.hasFocus;
  const nativeAdd = EventTarget.prototype.addEventListener;
  const nativeDispatch = EventTarget.prototype.dispatchEvent;

  Object.defineProperty(Document.prototype, "hidden", {
    configurable: true,
    get() {
      if (win.__IG_ENHANCER_NO_PAUSE__) return false;
      if (hiddenDesc?.get) return hiddenDesc.get.call(this);
      return false;
    }
  });

  Object.defineProperty(Document.prototype, "visibilityState", {
    configurable: true,
    get() {
      if (win.__IG_ENHANCER_NO_PAUSE__) return "visible";
      if (visibilityDesc?.get) return visibilityDesc.get.call(this);
      return "visible";
    }
  });

  Document.prototype.hasFocus = function hasFocusPatch() {
    if (win.__IG_ENHANCER_NO_PAUSE__) return true;
    return nativeHasFocus.call(this);
  };

  EventTarget.prototype.addEventListener = function addEventListenerPatch(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean
  ) {
    if (win.__IG_ENHANCER_NO_PAUSE__ && type === "visibilitychange" && (this === document || this === window)) {
      return;
    }
    return nativeAdd.call(this, type, listener, options);
  };

  EventTarget.prototype.dispatchEvent = function dispatchEventPatch(event: Event) {
    if (win.__IG_ENHANCER_NO_PAUSE__ && event?.type === "visibilitychange" && this === document) {
      return true;
    }
    return nativeDispatch.call(this, event);
  };

  window.addEventListener("ig-enhancer:no-pause-set", (event: Event) => {
    const custom = event as CustomEvent<{ enabled?: boolean }>;
    win.__IG_ENHANCER_NO_PAUSE__ = Boolean(custom.detail?.enabled);
  });
})();
