const THEME_KEY = 'cableflow_theme';
const THEMES = [
 ['monochrome', 'Minimal Monochrome'],
 ['warm', 'Warm Editorial']
];

function currentTheme() {
 return document.documentElement.dataset.theme;
}

function applyTheme(theme) {
 document.documentElement.dataset.theme = theme === 'monochrome' ? 'monochrome' : 'warm';
}

try {
 applyTheme(localStorage.getItem(THEME_KEY));
} catch {
 applyTheme('warm');
}

function themeSwitcher() {
 return `<details class="theme-picker">
  <summary class="pill sm">${ic('palette',15)}Giao diện</summary>
  <fieldset class="theme-options" aria-label="Chọn giao diện">
   ${THEMES.map(([value,label])=>`<label><input type="radio" name="cableflow-theme" value="${value}" ${currentTheme()===value?'checked':''}>${label}</label>`).join('')}
  </fieldset>
 </details>`;
}

document.addEventListener('change', event => {
 const input = event.target;
 if (input.name !== 'cableflow-theme') return;
 applyTheme(input.value);
 try {
  localStorage.setItem(THEME_KEY, currentTheme());
 } catch {}
});

document.addEventListener('click', event => {
 const picker = document.querySelector('.theme-picker[open]');
 if (picker && !picker.contains(event.target)) picker.open = false;
});

document.addEventListener('keydown', event => {
 if (event.key !== 'Escape') return;
 const picker = document.querySelector('.theme-picker[open]');
 if (!picker) return;
 picker.open = false;
 picker.querySelector('summary').focus();
});
