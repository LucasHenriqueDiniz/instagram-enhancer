// Tab switching
const tabBtns = document.querySelectorAll<HTMLButtonElement>('.tab-btn');
const panels = document.querySelectorAll<HTMLElement>('.panel');

tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tabTarget;
    tabBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    panels.forEach(p => {
      p.classList.remove('active');
      if (p.dataset.tabPanel === target || p.id === 'panel-' + target) {
        p.classList.add('active');
      }
    });
  });
});

// Master toggle dot
const masterToggle = document.getElementById('enabled') as HTMLInputElement | null;
const masterDot = document.getElementById('masterDot') as HTMLElement | null;
if (masterToggle && masterDot) {
  masterToggle.addEventListener('change', () => {
    masterDot.classList.toggle('on', masterToggle.checked);
  });
}

// Language switcher - save and reload
const langSelect = document.getElementById('language') as HTMLSelectElement | null;
if (langSelect) {
  langSelect.addEventListener('change', () => {
    chrome.storage.sync.set({ language: langSelect.value }, () => {
      window.location.reload();
    });
  });
}

// Open options button
const openOptionsBtn = document.getElementById('openOptionsBtn') as HTMLButtonElement | null;
if (openOptionsBtn) {
  openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
}
