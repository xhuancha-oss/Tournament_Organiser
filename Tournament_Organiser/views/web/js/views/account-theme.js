export function applySettings(settings = { night_mode: false, sidebar_color: 'navy' }) {
  document.documentElement.dataset.theme = settings.night_mode ? 'night' : 'light';
  document.documentElement.dataset.sidebarColor = settings.sidebar_color;
}
